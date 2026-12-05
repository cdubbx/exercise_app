module.exports = {
  preset: 'react-native',
  // Exercise the real navigation router in regression tests.
  transformIgnorePatterns: ['node_modules/(?!((jest-)?react-native|@react-native(-community)?|@react-navigation)/)'],
};
