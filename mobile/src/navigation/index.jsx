import { ScanProvider } from '../context/ScanContext'
import React, { useCallback, useState } from 'react'
import { NavigationContainer, DefaultTheme, DarkTheme } from '@react-navigation/native'
import { createNativeStackNavigator } from '@react-navigation/native-stack'
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs'
import AppShell from './AppShell'
import LoadingOverlay from '../components/LoadingOverlay'
import { useAuth } from '../context/AuthContext'
import { useTheme } from '../context/ThemeContext'

import SplashScreen from '../screens/SplashScreen'

import PhoneScreen from '../screens/auth/PhoneScreen'
import OTPScreen from '../screens/auth/OTPScreen'
import CompleteProfileScreen from '../screens/auth/CompleteProfileScreen'
import HomeScreen from '../screens/HomeScreen'
import PredictScreen from '../screens/predict/PredictScreen'
import ResultScreen from '../screens/predict/ResultScreen'
import ChatScreen from '../screens/chat/ChatScreen'
import ProfileScreen from '../screens/profile/ProfileScreen'
import CommunityScreen from '../screens/community/CommunityScreen'
import MarketScreen from '../screens/market/MarketScreen'
import FarmsScreen from '../screens/farms/FarmsScreen'

import 'react-native-gesture-handler'

const Stack = createNativeStackNavigator()
const Tab = createBottomTabNavigator()

const hideTabs = () => null

function MainTabs({ navigation, route }) {
  return (
    <AppShell navigation={navigation} route={route}>
      <Tab.Navigator tabBar={hideTabs} screenOptions={{ headerShown: false }}>
        <Tab.Screen name="Home" component={HomeScreen} />
        <Tab.Screen name="Community" component={CommunityScreen} />
        <Tab.Screen name="Market" component={MarketScreen} />
        <Tab.Screen name="Profile" component={ProfileScreen} />
      </Tab.Navigator>
    </AppShell>
  )
}

function AuthStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="Phone" component={PhoneScreen} />
      <Stack.Screen name="OTP" component={OTPScreen} />
    </Stack.Navigator>
  )
}

function AppStack() {
  return (
    <Stack.Navigator>
      <Stack.Screen name="Main" component={MainTabs} options={{ headerShown: false }} />
      <Stack.Screen name="Farms" component={FarmsScreen} options={{ headerShown: false }} />
      <Stack.Screen
        name="Result"
        component={ResultScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="Predict"
        component={PredictScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="Chat"
        component={ChatScreen}
        options={{ headerShown: false }}
      />
    </Stack.Navigator>
  )
}

export default function AppNavigator() {
  const { farmer, loading } = useAuth()
  
  const { dark } = useTheme()
  const [isSplashLoading, setIsSplashLoading] = useState(true)
  const finishSplash = useCallback(() => setIsSplashLoading(false), [])
  return (
    <>
      {loading ? (!isSplashLoading && <LoadingOverlay />) : (
        <NavigationContainer theme={dark ? DarkTheme : DefaultTheme}>
          {farmer?.is_profile_complete ? <ScanProvider key={farmer.id}><AppStack /></ScanProvider> : farmer ? <ProfileSetupStack /> : <AuthStack />}
        </NavigationContainer>
      )}
      {isSplashLoading && <SplashScreen loading={loading} onAnimationComplete={finishSplash} />}
    </>
  )
}

function ProfileSetupStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="CompleteProfile" component={CompleteProfileScreen} />
    </Stack.Navigator>
  )
}
