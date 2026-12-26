module.exports = ({ config }) => {
  const googleServicesFile = process.env.GOOGLE_SERVICES_JSON;
  if (googleServicesFile) config.android.googleServicesFile = googleServicesFile;
  return config;
};
