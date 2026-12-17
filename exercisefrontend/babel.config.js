module.exports = {
  presets: ['module:@react-native/babel-preset'],
  plugins: [
    ['module:react-native-dotenv', 
      {
        envName: 'APP_ENV',
        moduleName: '@env',
        path: '.env',
        allowlist: ['API_BASE_URL', 'PHASE_2_ENABLED', 'USAGE_ANALYTICS_APP_VERSION']
      }
    ]
  ]
};
