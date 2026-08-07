const utils = require('zeppos-app-utils');
if (utils && utils.modules && typeof utils.modules.fetchDevices !== 'function') {
  utils.modules.fetchDevices = async () => ({ devices: [] });
}
if (utils && utils.config && typeof utils.config.getDeviceConf !== 'function') {
  utils.config.getDeviceConf = () => ({
    deviceTargets: utils.config.deviceTargets,
    OSV2Devices: utils.config.OSV2Devices,
  });
}
// This standalone npm package is a stale snapshot missing apiLevelLimit on
// every device entry, which makes zeus-cli's target filter reject all
// devices regardless of app.json content. Patch in a permissive range just
// to unblock local build validation.
if (utils && utils.config && utils.config.deviceTargets) {
  Object.values(utils.config.deviceTargets).forEach((d) => {
    if (!d.apiLevelLimit) d.apiLevelLimit = { min: '1.0.0', max: '99.0.0' };
  });
}
