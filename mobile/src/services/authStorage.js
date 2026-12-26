import AsyncStorage from '@react-native-async-storage/async-storage'
import * as SecureStore from 'expo-secure-store'
import { createSessionStore, nativeSessionStorage } from './sessionStore'

export const sessions = createSessionStore(nativeSessionStorage(SecureStore, AsyncStorage))
