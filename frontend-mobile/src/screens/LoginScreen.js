import React, { useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { initiateOtp, verifyOtp } from '../services/authService';

export function LoginScreen({ isOnline, onLoggedIn }) {
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [session, setSession] = useState('');
  const [step, setStep] = useState('email'); // 'email' | 'otp'
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function handleSendOtp() {
    if (!isOnline) {
      setError('Login requires an internet connection.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      const res = await initiateOtp(email.trim());
      setSession(res.data.session);
      setStep('otp');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifyOtp() {
    if (!isOnline) {
      setError('Login requires an internet connection.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      const data = await verifyOtp({ email: email.trim(), session, code: otp.trim() });
      onLoggedIn(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Sign In with Email OTP</Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {step === 'email' ? (
        <>
          <TextInput
            style={styles.input}
            placeholder="you@example.com"
            autoCapitalize="none"
            keyboardType="email-address"
            value={email}
            onChangeText={setEmail}
          />
          <TouchableOpacity style={styles.btn} onPress={handleSendOtp} disabled={busy}>
            {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Send OTP</Text>}
          </TouchableOpacity>
        </>
      ) : (
        <>
          <TextInput
            style={styles.input}
            placeholder="6-digit OTP"
            keyboardType="number-pad"
            value={otp}
            onChangeText={setOtp}
          />
          <TouchableOpacity style={styles.btn} onPress={handleVerifyOtp} disabled={busy}>
            {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Verify &amp; Login</Text>}
          </TouchableOpacity>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 20, margin: 16, elevation: 2 },
  title: { fontSize: 18, fontWeight: '700', color: '#0f172a', marginBottom: 12 },
  input: { borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 8, padding: 10, marginBottom: 12 },
  btn: { backgroundColor: '#0d9488', borderRadius: 8, padding: 12, alignItems: 'center' },
  btnText: { color: '#fff', fontWeight: '700' },
  error: { color: '#be123c', marginBottom: 10, fontSize: 13 },
});
