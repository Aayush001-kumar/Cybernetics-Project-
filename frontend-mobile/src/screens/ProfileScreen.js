import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { apiRequest } from '../services/apiClient';
import { enqueueOfflineAction } from '../offline/syncQueue';

export function ProfileScreen({ user, token, isOnline, onLogout, onQueued }) {
  const [notes, setNotes] = useState('');
  const [msg, setMsg] = useState('');

  async function saveNotes() {
    if (isOnline && token) {
      try {
        await apiRequest('/auth/profile', {
          method: 'PUT',
          token,
          body: { notes },
        });
        setMsg('Profile notes saved online.');
        return;
      } catch (err) {
        setMsg(err.message);
        return;
      }
    }
    await enqueueOfflineAction({ type: 'UPDATE_PROFILE', payload: { notes } });
    setMsg('Notes queued offline (Pending sync).');
    onQueued?.();
  }

  return (
    <View style={styles.card}>
      <Text style={styles.title}>{user?.name || user?.email}</Text>
      <Text style={styles.sub}>Role: {user?.role}</Text>
      {msg ? <Text style={styles.info}>{msg}</Text> : null}
      <TextInput
        style={styles.input}
        placeholder="Update health notes (works offline)"
        value={notes}
        onChangeText={setNotes}
        multiline
      />
      <TouchableOpacity style={styles.btn} onPress={saveNotes}>
        <Text style={styles.btnText}>Save Notes</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.logoutBtn} onPress={onLogout}>
        <Text style={styles.logoutText}>Sign Out</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 18, margin: 16, elevation: 1 },
  title: { fontSize: 17, fontWeight: '700', color: '#0f172a' },
  sub: { fontSize: 13, color: '#475569', marginBottom: 12 },
  info: { color: '#0f766e', fontSize: 12, marginBottom: 8 },
  input: { borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 8, padding: 10, minHeight: 70, marginBottom: 10 },
  btn: { backgroundColor: '#0d9488', borderRadius: 8, padding: 12, alignItems: 'center', marginBottom: 12 },
  btnText: { color: '#fff', fontWeight: '700' },
  logoutBtn: { borderWidth: 1, borderColor: '#be123c', borderRadius: 8, padding: 10, alignItems: 'center' },
  logoutText: { color: '#be123c', fontWeight: '700' },
});
