const fs = require('node:fs');
const path = require('node:path');

function matchesAndroidPackage(filePath, targetPackage) {
  if (!filePath || !targetPackage) return false;
  try {
    const resolved = path.isAbsolute(filePath) ? filePath : path.resolve(__dirname, filePath);
    if (!fs.existsSync(resolved)) return false;
    const parsed = JSON.parse(fs.readFileSync(resolved, 'utf8'));
    return Array.isArray(parsed.client)
      && parsed.client.some((c) => c?.client_info?.android_client_info?.package_name === targetPackage);
  } catch {
    return false;
  }
}

module.exports = ({ config }) => {
  const projectId = process.env.EXPO_PUBLIC_EAS_PROJECT_ID || config.extra?.eas?.projectId;
  const androidPackage = config.android?.package || '';
  const envGoogleServices = process.env.GOOGLE_SERVICES_JSON;
  const localGoogleServicesPath = path.join(__dirname, 'google-services.json');

  let googleServicesFile;
  if (envGoogleServices && matchesAndroidPackage(envGoogleServices, androidPackage)) {
    googleServicesFile = envGoogleServices;
  } else if (matchesAndroidPackage(localGoogleServicesPath, androidPackage)) {
    googleServicesFile = './google-services.json';
  } else if (matchesAndroidPackage(config.android?.googleServicesFile, androidPackage)) {
    googleServicesFile = config.android?.googleServicesFile;
  }

  const nativeIapEnabled = process.env.EXPO_PUBLIC_NATIVE_IAP_ENABLED === 'true';
  const baseBlocked = Array.isArray(config.android?.blockedPermissions)
    ? config.android.blockedPermissions
    : [];
  const nextBlockedPermissions = nativeIapEnabled
    ? baseBlocked.filter((perm) => perm !== 'com.android.vending.BILLING')
    : Array.from(new Set([...baseBlocked, 'com.android.vending.BILLING']));

  const nextAndroid = {
    ...config.android,
    blockedPermissions: nextBlockedPermissions,
  };
  if (googleServicesFile) {
    nextAndroid.googleServicesFile = googleServicesFile;
  } else {
    delete nextAndroid.googleServicesFile;
  }

  return {
    ...config,
    android: nextAndroid,
    extra: {
      ...config.extra,
      ...(projectId
        ? { eas: { ...config.extra?.eas, projectId } }
        : {}),
    },
  };
};
