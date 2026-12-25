import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.glassdrop.app",
  appName: "GlassDrop",
  webDir: "dist",
  backgroundColor: "#000000",
  server: {
    androidScheme: "http",
    cleartext: true,
  },
  android: {
    allowMixedContent: true,
    backgroundColor: "#000000",
  },
};

export default config;
