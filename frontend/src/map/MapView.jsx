import React, { useEffect, useState, useRef } from "react";
import { MapContainer, TileLayer, Marker, Popup, CircleMarker, Tooltip } from "react-leaflet";
import L from "leaflet";
import axios from "axios";

// small helper for CSV -> array-of-objects
function csvToJson(csv) {
  const lines = csv.trim().split("\n");
  const headers = lines[0].split(",").map(h => h.trim());
  return lines.slice(1).map(line => {
    const cols = line.split(",");
    const obj = {};
    headers.forEach((h, i) => obj[h] = cols[i] || "");
    return obj;
  });
}

// default center of India
const CENTER = [22.5937, 78.9629];
const ZOOM = 5;

// simple custom icon for police (optional)
const policeIcon = new L.Icon({
  iconUrl: "https://cdn-icons-png.flaticon.com/512/854/854878.png",
  iconSize: [26, 26],
  iconAnchor: [13, 26]
});

export default function MapView() {
  const [pois, setPois] = useState([]);
  const [events, setEvents] = useState([]);
  const mapRef = useRef();

  // load POIs from backend (CSV)
  useEffect(() => {
    axios.get("http://localhost:5000/api/pois")
      .then(res => {
        const parsed = csvToJson(res.data);
        // map columns: expect poi_id,name,type,city,latitude,longitude,... else adapt
        const mapped = parsed.map(r => ({
          id: r.poi_id || r.id || r.POI || "",
          name: r.name || r.Name || "",
          type: r.type || r.types || r.google_label || "",
          lat: parseFloat(r.latitude || r.lat || r.LAT || 0),
          lon: parseFloat(r.longitude || r.lon || r.LON || 0),
          risk: parseFloat(r.risk_score || 0)
        })).filter(p => p.lat && p.lon);
        setPois(mapped);
      })
      .catch(err => {
        console.error("Failed to load POIs", err);
      });
  }, []);

  // load live events once and then simulate (replay)
  useEffect(() => {
    axios.get("http://localhost:5000/api/live")
      .then(res => {
        const parsed = csvToJson(res.data);
        const mapped = parsed.map(r => ({
          event_id: r.event_id || r.event || "",
          lat: parseFloat(r.latitude || r.lat || 0),
          lon: parseFloat(r.longitude || r.lon || 0),
          time: r.timestamp || "",
          likelihood: parseFloat(r.incident_likelihood || 0),
          label: r.incident_label || "0"
        })).filter(e => e.lat && e.lon);
        setEvents(mapped);
      })
      .catch(err => console.error("Failed to load live events", err));
  }, []);

  // simple replay logic: move a marker every 800ms through events
  useEffect(() => {
    if (!events.length || !mapRef.current) return;
    let idx = 0;
    const replay = setInterval(() => {
      const ev = events[idx % events.length];
      // pan map slightly to event
      if (mapRef.current && ev) {
        mapRef.current.setView([ev.lat, ev.lon], Math.max(10, mapRef.current.getZoom()));
      }
      idx++;
    }, 1200);
    return () => clearInterval(replay);
  }, [events]);

  return (
    <MapContainer center={CENTER} zoom={ZOOM} style={{ height: "100vh", width: "100%" }} whenCreated={map => mapRef.current = map }>
      <TileLayer
        attribution='&copy; OpenStreetMap contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />

      {pois.map(p => (
        <Marker key={p.id + Math.random()} position={[p.lat, p.lon]} icon={policeIcon}>
          <Popup>
            <strong>{p.name}</strong><br/>
            Type: {p.type}<br/>
            Risk: {p.risk}
          </Popup>
        </Marker>
      ))}

      {/* show small circle markers for live events, color by likelihood */}
      {events.map((e, i) => {
        const color = e.likelihood > 0.6 ? "red" : (e.likelihood > 0.4 ? "orange" : "green");
        return (
          <CircleMarker key={e.event_id + i} center={[e.lat, e.lon]} radius={6} color={color} fillOpacity={0.6}>
            <Tooltip>{`Risk: ${e.likelihood} (${e.label})`}</Tooltip>
          </CircleMarker>
        );
      })}

    </MapContainer>
  );
}
