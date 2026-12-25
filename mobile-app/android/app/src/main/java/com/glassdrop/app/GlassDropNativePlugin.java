package com.glassdrop.app;

import android.app.DownloadManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ClipData;
import android.content.Intent;
import android.content.ClipboardManager;
import android.content.ContentResolver;
import android.content.Context;
import android.database.Cursor;
import android.net.Uri;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.provider.OpenableColumns;
import android.util.Base64;

import androidx.core.app.NotificationCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InterfaceAddress;
import java.net.NetworkInterface;
import java.nio.charset.StandardCharsets;
import java.util.Enumeration;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "GlassDropNative")
public class GlassDropNativePlugin extends Plugin {

    private static final int DISCOVERY_PORT = 47475;
    private static final int MAX_SHARE_BYTES = 25 * 1024 * 1024;
    private static final String CHANNEL_ID = "glassdrop_transfers";
    private static final ExecutorService EXECUTOR = Executors.newCachedThreadPool();
    private static volatile JSObject pendingShare = null;

    public static void setPendingShare(JSObject payload) {
        pendingShare = payload;
    }

    public static JSObject buildSharePayload(Context context, android.content.Intent intent) {
        if (intent == null) return null;
        String action = intent.getAction();
        String type = intent.getType();
        if (action == null) return null;

        try {
            if (android.content.Intent.ACTION_SEND.equals(action)) {
                Uri stream = getStreamExtra(intent);
                if (stream != null) {
                    JSObject fileObj = readUriToJSObject(context, stream, type);
                    if (fileObj == null) return null;
                    JSArray files = new JSArray();
                    files.put(fileObj);
                    JSObject payload = new JSObject();
                    payload.put("type", "file");
                    payload.put("files", files);
                    return payload;
                }
                String text = intent.getStringExtra(android.content.Intent.EXTRA_TEXT);
                if (text != null && !text.trim().isEmpty()) {
                    String trimmed = text.trim();
                    JSObject payload = new JSObject();
                    if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
                        payload.put("type", "url");
                        payload.put("url", trimmed);
                    } else {
                        payload.put("type", "text");
                        payload.put("text", text);
                    }
                    return payload;
                }
            } else if (android.content.Intent.ACTION_SEND_MULTIPLE.equals(action)) {
                java.util.ArrayList<Uri> streams = getStreamListExtra(intent);
                if (streams != null && !streams.isEmpty()) {
                    JSArray files = new JSArray();
                    for (Uri uri : streams) {
                        JSObject fileObj = readUriToJSObject(context, uri, type);
                        if (fileObj != null) files.put(fileObj);
                    }
                    if (files.length() > 0) {
                        JSObject payload = new JSObject();
                        payload.put("type", "files");
                        payload.put("files", files);
                        return payload;
                    }
                }
            }
        } catch (Exception ignored) {
        }
        return null;
    }

    @SuppressWarnings("deprecation")
    private static Uri getStreamExtra(android.content.Intent intent) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            return intent.getParcelableExtra(android.content.Intent.EXTRA_STREAM, Uri.class);
        }
        return intent.getParcelableExtra(android.content.Intent.EXTRA_STREAM);
    }

    @SuppressWarnings("deprecation")
    private static java.util.ArrayList<Uri> getStreamListExtra(android.content.Intent intent) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            return intent.getParcelableArrayListExtra(android.content.Intent.EXTRA_STREAM, Uri.class);
        }
        return intent.getParcelableArrayListExtra(android.content.Intent.EXTRA_STREAM);
    }

    private static JSObject readUriToJSObject(Context context, Uri uri, String fallbackType) {
        ContentResolver resolver = context.getContentResolver();
        String name = "shared-file";
        long size = -1;
        String mime = resolver.getType(uri);
        if (mime == null || mime.isEmpty()) {
            mime = (fallbackType != null && !fallbackType.isEmpty()) ? fallbackType : "application/octet-stream";
        }

        try (Cursor cursor = resolver.query(uri, null, null, null, null)) {
            if (cursor != null && cursor.moveToFirst()) {
                int nameIdx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                if (nameIdx >= 0 && !cursor.isNull(nameIdx)) {
                    name = cursor.getString(nameIdx);
                }
                int sizeIdx = cursor.getColumnIndex(OpenableColumns.SIZE);
                if (sizeIdx >= 0 && !cursor.isNull(sizeIdx)) {
                    size = cursor.getLong(sizeIdx);
                }
            }
        } catch (Exception ignored) {
        }

        try (InputStream is = resolver.openInputStream(uri)) {
            if (is == null) return null;
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[16384];
            int total = 0;
            int read;
            while ((read = is.read(buf)) != -1) {
                total += read;
                if (total > MAX_SHARE_BYTES) {
                    return null;
                }
                out.write(buf, 0, read);
            }
            byte[] bytes = out.toByteArray();
            JSObject obj = new JSObject();
            obj.put("name", name);
            obj.put("mimeType", mime);
            obj.put("size", size > 0 ? size : bytes.length);
            obj.put("base64", Base64.encodeToString(bytes, Base64.NO_WRAP));
            return obj;
        } catch (Exception e) {
            return null;
        }
    }

    @PluginMethod
    public void discoverPCs(PluginCall call) {
        int timeoutMs = call.getInt("timeoutMs", 2200);
        if (timeoutMs < 600) timeoutMs = 600;
        if (timeoutMs > 6000) timeoutMs = 6000;
        final int finalTimeout = timeoutMs;

        EXECUTOR.execute(() -> {
            Map<String, JSObject> found = new LinkedHashMap<>();
            WifiManager.MulticastLock lock = null;
            DatagramSocket socket = null;
            try {
                WifiManager wifi = (WifiManager) getContext().getApplicationContext().getSystemService(Context.WIFI_SERVICE);
                if (wifi != null) {
                    lock = wifi.createMulticastLock("GlassDropDiscovery");
                    lock.setReferenceCounted(false);
                    lock.acquire();
                }

                socket = new DatagramSocket(0);
                socket.setBroadcast(true);
                socket.setSoTimeout(350);

                byte[] query = "GLASSDROP_DISCOVER".getBytes(StandardCharsets.UTF_8);
                Set<InetAddress> targets = new HashSet<>();
                targets.add(InetAddress.getByName("255.255.255.255"));

                try {
                    Enumeration<NetworkInterface> ifaces = NetworkInterface.getNetworkInterfaces();
                    while (ifaces != null && ifaces.hasMoreElements()) {
                        NetworkInterface iface = ifaces.nextElement();
                        if (!iface.isUp() || iface.isLoopback()) continue;
                        for (InterfaceAddress ia : iface.getInterfaceAddresses()) {
                            InetAddress bc = ia.getBroadcast();
                            if (bc instanceof Inet4Address) {
                                targets.add(bc);
                            }
                        }
                    }
                } catch (Exception ignored) {
                }

                long start = System.currentTimeMillis();
                for (InetAddress target : targets) {
                    try {
                        socket.send(new DatagramPacket(query, query.length, target, DISCOVERY_PORT));
                    } catch (Exception ignored) {
                    }
                }

                byte[] buf = new byte[4096];
                long deadline = start + finalTimeout;
                while (System.currentTimeMillis() < deadline) {
                    try {
                        DatagramPacket pkt = new DatagramPacket(buf, buf.length);
                        socket.receive(pkt);
                        String text = new String(pkt.getData(), pkt.getOffset(), pkt.getLength(), StandardCharsets.UTF_8).trim();
                        if (!text.startsWith("{")) continue;
                        JSONObject json = new JSONObject(text);
                        if (!"GLASSDROP_PC".equals(json.optString("type"))) continue;

                        String ip = pkt.getAddress().getHostAddress();
                        JSONArray ips = json.optJSONArray("ips");
                        if (ip == null || ip.isEmpty()) {
                            if (ips != null && ips.length() > 0) {
                                ip = ips.optString(0);
                            }
                        }
                        if (ip == null || ip.isEmpty()) continue;

                        int port = json.optInt("port", 47474);
                        String key = json.optString("id", ip + ":" + port);

                        JSObject device = new JSObject();
                        device.put("id", key);
                        device.put("name", json.optString("name", json.optString("hostname", ip)));
                        device.put("ip", ip);
                        device.put("port", port);
                        device.put("platform", "Windows");
                        if (json.has("desktopPath")) {
                            device.put("desktopPath", json.optString("desktopPath"));
                        }
                        device.put("latencyMs", Math.max(1, (int) (System.currentTimeMillis() - start)));
                        found.put(key, device);
                    } catch (java.net.SocketTimeoutException ignored) {
                        // keep waiting until deadline
                    } catch (Exception ignored) {
                    }
                }
            } catch (Exception ignored) {
            } finally {
                if (socket != null) socket.close();
                if (lock != null && lock.isHeld()) lock.release();
            }

            JSArray devices = new JSArray();
            for (JSObject d : found.values()) {
                devices.put(d);
            }
            JSObject result = new JSObject();
            result.put("devices", devices);
            call.resolve(result);
        });
    }

    @PluginMethod
    public void readClipboard(PluginCall call) {
        new Handler(Looper.getMainLooper()).post(() -> {
            String text = "";
            try {
                ClipboardManager cm = (ClipboardManager) getContext().getSystemService(Context.CLIPBOARD_SERVICE);
                if (cm != null && cm.hasPrimaryClip()) {
                    ClipData clip = cm.getPrimaryClip();
                    if (clip != null && clip.getItemCount() > 0) {
                        CharSequence cs = clip.getItemAt(0).coerceToText(getContext());
                        if (cs != null) text = cs.toString();
                    }
                }
            } catch (Exception ignored) {
            }
            JSObject result = new JSObject();
            result.put("text", text);
            call.resolve(result);
        });
    }

    @PluginMethod
    public void writeClipboard(PluginCall call) {
        String text = call.getString("text", "");
        new Handler(Looper.getMainLooper()).post(() -> {
            try {
                ClipboardManager cm = (ClipboardManager) getContext().getSystemService(Context.CLIPBOARD_SERVICE);
                if (cm != null) {
                    cm.setPrimaryClip(ClipData.newPlainText("GlassDrop", text));
                }
                call.resolve();
            } catch (Exception e) {
                call.reject("Clipboard write failed", e);
            }
        });
    }

    @PluginMethod
    public void getPendingShare(PluginCall call) {
        JSObject result = new JSObject();
        result.put("payload", pendingShare != null ? pendingShare : JSONObject.NULL);
        call.resolve(result);
    }

    @PluginMethod
    public void clearPendingShare(PluginCall call) {
        pendingShare = null;
        call.resolve();
    }

    @PluginMethod
    public void saveDownloadedFile(PluginCall call) {
        String url = call.getString("url", "");
        String filename = call.getString("filename", "glassdrop-file");
        JSObject result = new JSObject();
        try {
            DownloadManager dm = (DownloadManager) getContext().getSystemService(Context.DOWNLOAD_SERVICE);
            if (dm == null || url == null || url.isEmpty()) {
                result.put("saved", false);
                call.resolve(result);
                return;
            }
            String safeName = new java.io.File(filename).getName();
            if (safeName == null || safeName.trim().isEmpty()) {
                safeName = "glassdrop-file";
            }
            DownloadManager.Request req = new DownloadManager.Request(Uri.parse(url));
            req.setTitle(safeName);
            req.setDescription("Downloading from PC via GlassDrop");
            req.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            req.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, safeName);
            dm.enqueue(req);
            result.put("saved", true);
            result.put("path", "Downloads/" + safeName);
        } catch (Exception e) {
            result.put("saved", false);
        }
        call.resolve(result);
    }

    @PluginMethod
    public void requestNotificationPermission(PluginCall call) {
        JSObject result = new JSObject();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            boolean granted = androidx.core.content.ContextCompat.checkSelfPermission(
                    getContext(), android.Manifest.permission.POST_NOTIFICATIONS
            ) == android.content.pm.PackageManager.PERMISSION_GRANTED;
            if (!granted && getActivity() != null) {
                androidx.core.app.ActivityCompat.requestPermissions(
                        getActivity(),
                        new String[]{android.Manifest.permission.POST_NOTIFICATIONS},
                        1001
                );
            }
            result.put("granted", granted);
        } else {
            result.put("granted", true);
        }
        call.resolve(result);
    }

    @PluginMethod
    public void showTransferNotification(PluginCall call) {
        int id = call.getInt("id", 9001);
        String title = call.getString("title", "GlassDrop");
        String body = call.getString("body", "");
        Boolean ongoing = call.getBoolean("ongoing", false);
        String status = call.getString("status", "progress");
        Integer progress = call.getInt("progress");

        try {
            NotificationManager nm = (NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) {
                call.resolve();
                return;
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                NotificationChannel channel = new NotificationChannel(
                        CHANNEL_ID,
                        "GlassDrop Transfers",
                        NotificationManager.IMPORTANCE_LOW
                );
                channel.setDescription("Live file transfer and clipboard sync status");
                nm.createNotificationChannel(channel);
            }

            Intent openIntent = new Intent(getContext(), MainActivity.class);
            openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            int piFlags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                    ? PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                    : PendingIntent.FLAG_UPDATE_CURRENT;
            PendingIntent pendingIntent = PendingIntent.getActivity(getContext(), 0, openIntent, piFlags);

            int iconRes = "success".equals(status)
                    ? android.R.drawable.stat_sys_upload_done
                    : "error".equals(status)
                            ? android.R.drawable.stat_notify_error
                            : android.R.drawable.stat_sys_upload;

            int accentColor = "error".equals(status) ? 0xFFEF4444 : 0xFF22C55E;

            NotificationCompat.Builder builder = new NotificationCompat.Builder(getContext(), CHANNEL_ID)
                    .setSmallIcon(iconRes)
                    .setContentTitle(title)
                    .setContentText(body)
                    .setColor(accentColor)
                    .setContentIntent(pendingIntent)
                    .setOnlyAlertOnce(true)
                    .setAutoCancel(!Boolean.TRUE.equals(ongoing))
                    .setOngoing(Boolean.TRUE.equals(ongoing))
                    .setPriority(NotificationCompat.PRIORITY_LOW);

            if ("progress".equals(status) && Boolean.TRUE.equals(ongoing)) {
                if (progress != null && progress >= 0 && progress <= 100) {
                    builder.setProgress(100, progress, false);
                } else {
                    builder.setProgress(0, 0, true);
                }
            } else {
                builder.setProgress(0, 0, false);
            }

            nm.notify(id, builder.build());
        } catch (Exception ignored) {
        }
        call.resolve();
    }

    @PluginMethod
    public void haptic(PluginCall call) {
        String style = call.getString("style", "light");
        try {
            Vibrator vibrator;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                VibratorManager vm = (VibratorManager) getContext().getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                vibrator = vm != null ? vm.getDefaultVibrator() : null;
            } else {
                vibrator = (Vibrator) getContext().getSystemService(Context.VIBRATOR_SERVICE);
            }
            if (vibrator != null && vibrator.hasVibrator()) {
                long ms = "success".equals(style) ? 20 : "heavy".equals(style) ? 28 : "medium".equals(style) ? 14 : 9;
                int amp = "heavy".equals(style) ? 200 : "success".equals(style) ? 160 : 90;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    vibrator.vibrate(VibrationEffect.createOneShot(ms, amp));
                } else {
                    vibrator.vibrate(ms);
                }
            }
        } catch (Exception ignored) {
        }
        call.resolve();
    }
}
