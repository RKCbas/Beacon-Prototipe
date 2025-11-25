// HomeScreen.tsx (TypeScript)
import React, { JSX, useEffect, useRef, useState } from "react";
import { PermissionsAndroid, Platform, ScrollView, Text, View } from "react-native";
import { BleManager, Device } from "react-native-ble-plx";

type Beacon = {
  id: string;
  name: string | null;
  rssi: number | null;
  manufacturerData: string | null;
  lastSeen: number; // timestamp
  distance?: number | null; // meters (estimación)
};

function rssiToDistance(rssi: number | null, txPower = -59) {
  // Estimación simple; txPower por defecto -59 (común en iBeacon)
  if (rssi === null || rssi === undefined) return null;
  const ratio = rssi / txPower;
  if (ratio < 1) {
    return Math.pow(ratio, 10);
  } else {
    return (0.89976) * Math.pow(ratio, 7.7095) + 0.111;
  }
}

export default function HomeScreen(): JSX.Element {
  const [beacons, setBeacons] = useState<Beacon[]>([]);
  // usar useRef para que BleManager se mantenga entre renders
  const managerRef = useRef<BleManager | null>(null);

  useEffect(() => {
    managerRef.current = new BleManager();

    (async () => {
      // permisos solo en Android
      if (Platform.OS === "android") {
        await PermissionsAndroid.requestMultiple([
          PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
          PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
          PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
        ]);
      }

      startScan();
    })();

    return () => {
      // cleanup
      try {
        managerRef.current?.stopDeviceScan();
        managerRef.current?.destroy();
      } catch (e) {
        // noop
      }
      managerRef.current = null;
    };
     
  }, []);

  function startScan() {
    const manager = managerRef.current;
    if (!manager) return;

    console.log("🔍 Iniciando escaneo...");

    manager.startDeviceScan(null, { scanMode: 2 }, (error, device) => {
      if (error) {
        console.log("Scan error:", error);
        return;
      }

      if (!device) return;

      // Solo procesar si tiene manufacturerData (iBeacon/eddystone) o si quieres todos los dispositivos quita esta condición
      const mData = (device as Device).manufacturerData ?? null;

      // crea el objeto beacon
      const newBeacon: Beacon = {
        id: device.id,
        name: device.name ?? null,
        rssi: device.rssi ?? null,
        manufacturerData: mData,
        lastSeen: Date.now(),
        distance: rssiToDistance(device.rssi ?? null),
      };

      // actualizar estado: si existe actualiza (RSSI, lastSeen), si no agrega
      setBeacons((prev) => {
        // buscar por id
        const idx = prev.findIndex((b) => b.id === newBeacon.id);
        if (idx === -1) {
          // nuevo
          return [newBeacon, ...prev];
        } else {
          // actualizar existente
          const updated = [...prev];
          updated[idx] = {
            ...updated[idx],
            name: newBeacon.name ?? updated[idx].name,
            rssi: newBeacon.rssi,
            manufacturerData: newBeacon.manufacturerData ?? updated[idx].manufacturerData,
            lastSeen: newBeacon.lastSeen,
            distance: newBeacon.distance,
          };
          // opcional: mover al inicio para mostrar los más recientes primero
          const [item] = updated.splice(idx, 1);
          updated.unshift(item);
          return updated;
        }
      });
    });
  }

  return (
    <View style={{ flex: 1, padding: 16 }}>
      <Text style={{ fontSize: 20, fontWeight: "700", marginBottom: 12 }}>
        Beacons detectados
      </Text>

      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
        {beacons.length === 0 && <Text style={{ color: "gray" }}>Buscando...</Text>}

        {beacons.map((b) => (
          <View
            key={b.id}
            style={{
              padding: 12,
              marginBottom: 10,
              backgroundColor: "#f3f4f6",
              borderRadius: 8,
            }}
          >
            <Text style={{ fontWeight: "600" }}>ID: {b.id}</Text>
            <Text>Nombre: {b.name ?? "N/A"}</Text>
            <Text>RSSI: {b.rssi ?? "N/A"}</Text>
            <Text>Manufacturer (base64): {b.manufacturerData ?? "N/A"}</Text>
            <Text>
              Distancia aproximada:{" "}
              {b.distance === null || b.distance === undefined ? "N/A" : b.distance.toFixed(2) + " m"}
            </Text>
            <Text style={{ color: "gray", fontSize: 12 }}>
              Última vez: {new Date(b.lastSeen).toLocaleTimeString()}
            </Text>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}
