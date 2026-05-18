import { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { useColorScheme } from 'react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { lightTheme, darkTheme } from '../theme'

const ThemeContext = createContext()

export function useTheme() {
  return useContext(ThemeContext)
}

export function ThemeProvider({ children }) {
  const systemScheme = useColorScheme()
  const [theme, setTheme] = useState('light')
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    AsyncStorage.getItem('pesowise_theme').then(stored => {
      if (stored === 'dark' || stored === 'light') {
        setTheme(stored)
      } else {
        setTheme(systemScheme === 'dark' ? 'dark' : 'light')
      }
      setLoaded(true)
    })
  }, [systemScheme])

  const toggleTheme = useCallback(() => {
    setTheme(prev => {
      const next = prev === 'dark' ? 'light' : 'dark'
      AsyncStorage.setItem('pesowise_theme', next)
      return next
    })
  }, [])

  const isDark = theme === 'dark'
  const colors = isDark ? darkTheme : lightTheme

  if (!loaded) return null

  return (
    <ThemeContext.Provider value={{ theme, isDark, toggleTheme, colors }}>
      {children}
    </ThemeContext.Provider>
  )
}
