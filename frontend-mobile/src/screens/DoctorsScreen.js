import React, { useEffect, useState } from 'react';
import {
  FlatList,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { apiRequest } from '../services/apiClient';
import { getCachedJson, setCachedJson } from '../offline/storage';
import { enqueueOfflineAction } from '../offline/syncQueue';

export function DoctorsScreen({ token, isOnline, onQueued }) {
  const [doctors, setDoctors] = useState([]);
  const [q, setQ] = useState('');
  const [selected, setSelected] = useState(null);
  const [reason, setReason] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      if (isOnline) {
        try {
          const res = await apiRequest(`/doctors?limit=25&q=${encodeURIComponent(q)}`);
          if (active) {
            setDoctors(res.data || []);
            await setCachedJson('cached_doctors', res.data || []);
          }
          return;
        } catch {
          // fallback to cache
        }
      }
      const cached = await getCachedJson('cached_doctors', []);
      const filtered = q
        ? cached.filter((d) => d.name?.toLowerCase().includes(q.toLowerCase()))
        : cached;
      if (active) setDoctors(filtered);
    }
    load();
    return () => { active = false; };
  }, [q, isOnline]);

  async function handleBook(doctor) {
    const slotStartUtc = new Date(Date.now() + 24 * 3600 * 1000).toISOString();
    const payload = {
      doctorId: doctor.doctorId,
      slotStartUtc,
      reason: reason.trim() || 'Mobile consultation',
    };

    if (isOnline) {
      try {
        await apiRequest('/appointments', { method: 'POST', token, body: payload });
        setStatusMsg(`Booked with ${doctor.name}`);
        setSelected(null);
        setReason('');
        return;
      } catch (err) {
        setStatusMsg(err.message);
        return;
      }
    }

    await enqueueOfflineAction({ type: 'CREATE_APPOINTMENT', payload });
    setStatusMsg(`Queued offline for ${doctor.name} (Pending sync)`);
    setSelected(null);
    setReason('');
    onQueued?.();
  }

  return (
    <View style={styles.container}>
      <TextInput
        style={styles.search}
        placeholder="Search doctors..."
        value={q}
        onChangeText={setQ}
      />
      {statusMsg ? <Text style={styles.info}>{statusMsg}</Text> : null}
      <FlatList
        data={doctors}
        keyExtractor={(item) => item.doctorId}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <Text style={styles.name}>{item.name}</Text>
            <Text style={styles.meta}>{item.specialty} • ₹{item.consultationFeeInr}</Text>
            {selected?.doctorId === item.doctorId ? (
              <View style={styles.bookBox}>
                <TextInput
                  style={styles.input}
                  placeholder="Visit reason"
                  value={reason}
                  onChangeText={setReason}
                />
                <TouchableOpacity style={styles.btn} onPress={() => handleBook(item)}>
                  <Text style={styles.btnText}>
                    {isOnline ? 'Confirm Booking' : 'Queue Offline Request'}
                  </Text>
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity style={styles.btnOutline} onPress={() => setSelected(item)}>
                <Text style={styles.btnOutlineText}>Book Appointment</Text>
              </TouchableOpacity>
            )}
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 12 },
  search: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 8, padding: 10, marginBottom: 10 },
  info: { backgroundColor: '#ccfbf1', color: '#115e59', padding: 8, borderRadius: 6, marginBottom: 8, fontSize: 12 },
  card: { backgroundColor: '#fff', borderRadius: 10, padding: 14, marginBottom: 10, elevation: 1 },
  name: { fontSize: 15, fontWeight: '700', color: '#0f172a' },
  meta: { fontSize: 12, color: '#475569', marginTop: 2, marginBottom: 8 },
  bookBox: { marginTop: 6 },
  input: { borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 6, padding: 8, marginBottom: 8 },
  btn: { backgroundColor: '#0d9488', borderRadius: 6, padding: 10, alignItems: 'center' },
  btnText: { color: '#fff', fontWeight: '700', fontSize: 12 },
  btnOutline: { borderWidth: 1, borderColor: '#0d9488', borderRadius: 6, padding: 8, alignItems: 'center' },
  btnOutlineText: { color: '#0d9488', fontWeight: '600', fontSize: 12 },
});
