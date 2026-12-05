import React, { useEffect, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { apiRequest } from '../services/apiClient';
import { getCachedJson, setCachedJson } from '../offline/storage';

export function PrescriptionsScreen({ token, isOnline }) {
  const [items, setItems] = useState([]);

  useEffect(() => {
    let active = true;
    async function load() {
      if (isOnline && token) {
        try {
          const res = await apiRequest('/prescriptions?limit=25', { token });
          if (active) {
            setItems(res.data || []);
            await setCachedJson('cached_prescriptions', res.data || []);
          }
          return;
        } catch {
          // fallback
        }
      }
      const cached = await getCachedJson('cached_prescriptions', []);
      if (active) setItems(cached);
    }
    load();
    return () => { active = false; };
  }, [token, isOnline]);

  return (
    <View style={styles.container}>
      <FlatList
        data={items}
        keyExtractor={(item) => item.prescriptionId}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <Text style={styles.title}>{item.diagnosis}</Text>
            <Text style={styles.sub}>
              {(item.medications || []).map((m) => `${m.name} (${m.dosage})`).join(', ')}
            </Text>
          </View>
        )}
        ListEmptyComponent={<Text style={styles.empty}>No prescriptions cached.</Text>}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 12 },
  card: { backgroundColor: '#fff', borderRadius: 10, padding: 14, marginBottom: 10, elevation: 1 },
  title: { fontSize: 14, fontWeight: '700', color: '#0f172a' },
  sub: { fontSize: 12, color: '#475569', marginTop: 4 },
  empty: { textAlign: 'center', color: '#64748b', marginTop: 24 },
});
