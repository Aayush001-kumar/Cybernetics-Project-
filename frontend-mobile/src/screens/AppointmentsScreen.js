import React, { useEffect, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { apiRequest } from '../services/apiClient';
import { getCachedJson, setCachedJson } from '../offline/storage';
import { getSyncQueue } from '../offline/syncQueue';

export function AppointmentsScreen({ token, isOnline, syncTick }) {
  const [appointments, setAppointments] = useState([]);
  const [pending, setPending] = useState([]);

  useEffect(() => {
    let active = true;
    async function load() {
      const queue = await getSyncQueue();
      if (active) setPending(queue.filter((q) => q.type === 'CREATE_APPOINTMENT'));

      if (isOnline && token) {
        try {
          const res = await apiRequest('/appointments?limit=25', { token });
          if (active) {
            setAppointments(res.data || []);
            await setCachedJson('cached_appointments', res.data || []);
          }
          return;
        } catch {
          // fallback to cache
        }
      }
      const cached = await getCachedJson('cached_appointments', []);
      if (active) setAppointments(cached);
    }
    load();
    return () => { active = false; };
  }, [token, isOnline, syncTick]);

  const combined = [
    ...pending.map((p) => ({
      appointmentId: p.id,
      doctorName: `Doctor ${p.payload.doctorId}`,
      slotStartUtc: p.payload.slotStartUtc,
      status: 'PENDING_SYNC',
      reason: p.payload.reason,
    })),
    ...appointments,
  ];

  return (
    <View style={styles.container}>
      {!isOnline && (
        <Text style={styles.notice}>
          Offline mode: Report upload/download &amp; payments require internet.
        </Text>
      )}
      <FlatList
        data={combined}
        keyExtractor={(item) => item.appointmentId}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <View style={styles.row}>
              <Text style={styles.title}>{item.doctorName || 'Consultation'}</Text>
              <Text style={styles.badge}>
                {item.status === 'PENDING_SYNC' ? 'Pending sync' : item.status}
              </Text>
            </View>
            <Text style={styles.sub}>{new Date(item.slotStartUtc).toLocaleString()}</Text>
            <Text style={styles.sub}>{item.reason}</Text>
          </View>
        )}
        ListEmptyComponent={<Text style={styles.empty}>No appointments found.</Text>}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 12 },
  notice: { backgroundColor: '#fef3c7', color: '#92400e', padding: 8, borderRadius: 6, marginBottom: 8, fontSize: 12 },
  card: { backgroundColor: '#fff', borderRadius: 10, padding: 14, marginBottom: 10, elevation: 1 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 14, fontWeight: '700', color: '#0f172a' },
  badge: { fontSize: 11, fontWeight: '700', color: '#0f766e', backgroundColor: '#ccfbf1', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10 },
  sub: { fontSize: 12, color: '#475569', marginTop: 4 },
  empty: { textAlign: 'center', color: '#64748b', marginTop: 24 },
});
