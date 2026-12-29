const { withGradleProperties } = require("expo/config-plugins");

/**
 * Gives Android builds 4 GB of memory. Expo's template allows 2 GB, which isn't enough for
 * code shrinking (R8) in release builds. Only affects the computer doing the build.
 */
module.exports = (config) =>
  withGradleProperties(config, (config) => {
    const key = "org.gradle.jvmargs";
    config.modResults = config.modResults.filter((item) => item.key !== key);
    config.modResults.push({ type: "property", key, value: "-Xmx4096m -XX:MaxMetaspaceSize=1024m" });
    return config;
  });
