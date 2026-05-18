import { Tabs } from 'expo-router'
import { View, TouchableOpacity, StyleSheet, Text } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTheme } from '../../src/contexts/ThemeContext'

function TabBar({ state, descriptors, navigation }) {
  const { colors } = useTheme()
  const insets = useSafeAreaInsets()

  const mainTabs = [
    { name: 'index', label: 'Home', icon: 'home' },
    { name: 'budget', label: 'Budget', icon: 'pie-chart' },
    { name: 'banks', label: 'Banks', icon: 'card' },
    { name: 'more', label: 'More', icon: 'menu' },
  ]

  return (
    <View style={[styles.container, {
      backgroundColor: colors.navBg,
      borderTopColor: colors.borderSolid,
      paddingBottom: insets.bottom || 8,
    }]}>
      {state.routes.map((route, index) => {
        const tab = mainTabs[index]
        if (!tab) return null
        const isFocused = state.index === index
        const color = isFocused ? colors.primary : colors.textHint

        return (
          <TouchableOpacity
            key={route.key}
            onPress={() => navigation.navigate(route.name)}
            style={styles.tab}
            activeOpacity={0.7}
          >
            <Ionicons name={isFocused ? tab.icon : `${tab.icon}-outline`} size={24} color={color} />
            <Text style={[styles.label, { color }]}>{tab.label}</Text>
          </TouchableOpacity>
        )
      })}
    </View>
  )
}

export default function TabsLayout() {
  return (
    <Tabs
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="budget" />
      <Tabs.Screen name="banks" />
      <Tabs.Screen name="more" />
    </Tabs>
  )
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 8,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  label: {
    fontSize: 10,
    fontWeight: '500',
  },
})
