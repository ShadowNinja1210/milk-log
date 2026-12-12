import { createClient } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import aesjs from 'aes-js';

/**
 * Session storage that keeps the token safe on the phone.
 * SecureStore (Keystore-backed) has a ~2KB limit, so we keep only a random
 * AES-256 key there and store the AES-encrypted session in AsyncStorage.
 */
class LargeSecureStore {
  private async getKey(name: string): Promise<Uint8Array> {
    const keyName = `k_${name}`;
    const existing = await SecureStore.getItemAsync(keyName);
    if (existing) return aesjs.utils.hex.toBytes(existing);
    const key = Crypto.getRandomBytes(32);
    await SecureStore.setItemAsync(keyName, aesjs.utils.hex.fromBytes(key));
    return key;
  }

  async getItem(key: string): Promise<string | null> {
    const enc = await AsyncStorage.getItem(key);
    if (!enc) return null;
    try {
      const cipherKey = await this.getKey(key);
      const ctr = new aesjs.ModeOfOperation.ctr(cipherKey, new aesjs.Counter(1));
      return aesjs.utils.utf8.fromBytes(ctr.decrypt(aesjs.utils.hex.toBytes(enc)));
    } catch {
      return null;
    }
  }

  async setItem(key: string, value: string): Promise<void> {
    const cipherKey = await this.getKey(key);
    const ctr = new aesjs.ModeOfOperation.ctr(cipherKey, new aesjs.Counter(1));
    const enc = ctr.encrypt(aesjs.utils.utf8.toBytes(value));
    await AsyncStorage.setItem(key, aesjs.utils.hex.fromBytes(enc));
  }

  async removeItem(key: string): Promise<void> {
    await AsyncStorage.removeItem(key);
    await SecureStore.deleteItemAsync(`k_${key}`);
  }
}

export const secureStorage = new LargeSecureStore();

const url = process.env.EXPO_PUBLIC_SUPABASE_URL!;
const key = process.env.EXPO_PUBLIC_SUPABASE_KEY!;

export const supabase = createClient(url, key, {
  auth: {
    storage: secureStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
    flowType: 'pkce',
  },
});
