// --- PASTE YOUR WEATHER API KEY HERE ---
const WEATHER_API_KEY = "b5c145737cd6e7f336726d8049db7282";
// -------------------------------------

import L from "leaflet";
import "leaflet/dist/leaflet.css";
// Assuming you have firebase.js in the same directory
import { auth, db } from "./firebase.js";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { doc, setDoc, getDoc } from "firebase/firestore";

// Fix for default Leaflet marker icons needed in most environments
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl:
    "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  shadowUrl:
    "https://cdnjs.cloudflare.com/ajax/libs/leaflet/0.7.7/images/marker-shadow.png",
});

// --- Backend URL detection ---
// If you serve backend on same host use hostname, otherwise fallback to 127.0.0.1
// For mobile testing, replace the base automatically if needed (you can set window.BACKEND_BASE_URL in console)
const BACKEND_BASE =
  window.BACKEND_BASE_URL ||
  (location.hostname === "localhost" || location.hostname === ""
    ? "http://127.0.0.1:5000"
    : `http://${location.hostname}:5000`);

// --- 1. Setup Map ---
const map = L.map("map").setView([20.5937, 78.9629], 5); // Default to center of India
L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
  attribution:
    '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
}).addTo(map);

let currentUserLocation = null;
let currentUserId = null;
let poiLayerGroup = L.layerGroup().addTo(map);

// --- 2. Check if user is logged in (Authentication Flow) ---
onAuthStateChanged(auth, (user) => {
  if (user) {
    currentUserId = user.uid;
    // wait for DOM ready (in case script loaded before body) then start
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", startApp);
    } else {
      startApp();
    }
  } else {
    // Redirect logic - use console log for now; uncomment redirect if you have login page
    console.log("User logged out — redirecting to login if needed.");
    // window.location.href = "index.html";
  }
});

// --- 3. Custom Marker Icons (using your provided icons) ---
const userIcon = L.icon({
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
  shadowSize: [41, 41],
});
const policeIcon = L.icon({
  iconUrl:
    "https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-blue.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
  shadowSize: [41, 41],
});
const hospitalIcon = L.icon({
  iconUrl:
    "https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-green.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
  shadowSize: [41, 41],
});

// --- 4. Function to call AI "Brain" (Port 6001) ---
async function getRiskPrediction(
  lat,
  lon,
  time_hour,
  day_of_week,
  weather_desc = ""
) {
  const body = { lat, lon, time_hour, day_of_week, weather_desc };
  try {
    const response = await fetch("http://127.0.0.1:6001/predict", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!response.ok) {
      let errorText = "";
      try {
        const errJson = await response.json();
        errorText = errJson.error || response.statusText;
      } catch {
        errorText = response.statusText;
      }
      throw new Error(`AI Server error: ${errorText}`);
    }
    const data = await response.json();
    return data.risk_level;
  } catch (error) {
    console.error("AI Prediction Failed:", error);
    return "N/A (AI server is down)";
  }
}

// --- 5. Function to call Weather API (updated to return description) ---
async function fetchWeather(lat, lon) {
  const weatherText = document.querySelector("#weather-text");
  const sunsetText = document.querySelector("#sunset-text");
  let weatherDescription = "clear sky"; // Default fallback

  try {
    const response = await fetch(
      `https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lon}&appid=${WEATHER_API_KEY}&units=metric`
    );

    if (!response.ok) {
      const errorText = await response.text();
      console.error("Weather API Error Response:", errorText);
      throw new Error(`Weather API failed with status ${response.status}`);
    }

    const data = await response.json();

    // Update UI fields
    weatherDescription = data.weather[0].description;
    if (weatherText)
      weatherText.textContent = `Weather: ${weatherDescription} (${data.main.temp.toFixed(
        0
      )}°C)`;
    if (sunsetText)
      sunsetText.textContent = `Sunset Today: ${new Date(
        data.sys.sunset * 1000
      ).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
  } catch (error) {
    if (weatherText)
      weatherText.innerHTML = `<strong style="color: red;">Weather: API Error.</strong>`;
    if (sunsetText) sunsetText.textContent = "Sunset: N/A";
    console.error("fetchWeather error:", error);
    weatherDescription = "clear sky"; // Ensure fallback on error
  }
  return weatherDescription;
}

// --- 6. Function to show a risk popup ---
async function checkAndShowRisk(latlng, time_hour_override = null) {
  const now = new Date();
  const time_hour =
    time_hour_override !== null ? time_hour_override : now.getHours();
  const days = [
    "Sunday",
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
  ];
  const day_of_week = days[now.getDay()];

  // Fetch weather data for the clicked location
  const weather_desc = await fetchWeather(latlng.lat, latlng.lng);

  const riskLevel = await getRiskPrediction(
    latlng.lat,
    latlng.lng,
    time_hour,
    day_of_week,
    weather_desc // Pass the actual weather description
  );

  let color = "#28a745";
  if (riskLevel === "Medium Risk") color = "#ffc107";
  if (riskLevel === "High Risk") color = "#dc3545";
  const timeString =
    time_hour_override !== null ? `at ${time_hour}:00` : `(Current Time)`;
  L.popup()
    .setLatLng(latlng)
    .setContent(
      `<div style="text-align: center;">
                <strong style="font-size: 1.1em;">Risk Check ${timeString}</strong>
                <hr style="margin: 4px 0;">
                <strong style="color: ${color}; font-size: 1.2em;">${riskLevel}</strong>
            </div>`
    )
    .openOn(map);
}

// --- 7. Function when User Location is Found ---
async function onLocationFound(e) {
  currentUserLocation = e.latlng;
  map.setView(currentUserLocation, 16);

  // Clear any loading message from a previous error or initial state
  const statusText = document.querySelector("#status-text");
  if (statusText)
    statusText.textContent = "Location found. Click map to check risk.";

  // Fetch weather and get the description for the AI prediction
  const weatherDescription = await fetchWeather(
    currentUserLocation.lat,
    currentUserLocation.lng
  );

  const now = new Date();
  const riskLevel = await getRiskPrediction(
    currentUserLocation.lat,
    currentUserLocation.lng,
    now.getHours(),
    [
      "Sunday",
      "Monday",
      "Tuesday",
      "Wednesday",
      "Thursday",
      "Friday",
      "Saturday",
    ][now.getDay()],
    weatherDescription // Pass the fetched weather
  );

  let color = "#28a745";
  if (riskLevel === "Medium Risk") color = "#ffc107";
  if (riskLevel === "High Risk") color = "#dc3545";

  L.marker(currentUserLocation, { icon: userIcon })
    .addTo(map)
    .bindPopup(
      `<div style="text-align: center;">
                <strong>You are here</strong>
                <br/>(within ${e.accuracy.toFixed(0)} meters)
                <hr style="margin: 4px 0;">
                <strong style="color: ${color}; font-size: 1.1em;">Risk: ${riskLevel}</strong>
            </div>`
    )
    .openPopup();

  L.circle(currentUserLocation, {
    radius: e.accuracy / 2,
    color: "#007bff",
    opacity: 0.5,
  }).addTo(map);

  // Immediately fetch POIs once location is centered
  fetchDynamicPois();
}

// --- 8. Geolocation Error Handler (CRITICAL FIX) ---
function onLocationError(e) {
  console.error("🚨 GEOLOCATION ERROR:", e?.message || e);

  // Set map to a default, reasonable location if user denies permission
  const defaultLocation = { lat: 20.5937, lng: 78.9629 }; // Center of India
  map.setView(defaultLocation, 5);

  // Update status text on the UI
  const statusText = document.querySelector("#status-text");
  if (statusText) {
    statusText.innerHTML = `<strong style="color: red;">Location Error: ${
      e?.message || "unknown"
    }. Using default map view.</strong>`;
  }

  // Do not use alert(), log to console instead and inform user via UI text if possible
  console.log(
    `User denied location access or error occurred: ${e?.message || e}.`
  );
}

// --- 9. Dynamic POI Function (Already included, kept as-is) ---
async function fetchDynamicPois() {
  const boundsObj = map.getBounds();
  const south = boundsObj.getSouth();
  const west = boundsObj.getWest();
  const north = boundsObj.getNorth();
  const east = boundsObj.getEast();
  const bboxForOverpass = `${south},${west},${north},${east}`;
  console.log(`Fetching POIs for: ${bboxForOverpass}`);

  poiLayerGroup.clearLayers(); // Clear old markers

  // This query is smarter: it looks for amenity AND landuse
  const query = `
        [out:json][timeout:30];
        (
            node["amenity"="hospital"](${bboxForOverpass});
            way["amenity"="hospital"](${bboxForOverpass});
            relation["amenity"="hospital"](${bboxForOverpass});

            node["amenity"="police"](${bboxForOverpass});
            way["amenity"="police"](${bboxForOverpass});
            relation["amenity"="police"](${bboxForOverpass});

            node["landuse"="police"](${bboxForOverpass});
            way["landuse"="police"](${bboxForOverpass});
        );
        out center;
    `;

  try {
    const response = await fetch("https://overpass-api.de/api/interpreter", {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: query,
    });
    if (!response.ok) {
      console.error("Overpass API returned HTTP", response.status);
      return;
    }
    const data = await response.json();
    if (!Array.isArray(data.elements) || data.elements.length === 0) {
      console.log("No POIs found in current bounds.");
      return;
    }

    let count = 0;
    data.elements.forEach((element) => {
      const el_lat = element.lat ?? (element.center && element.center.lat);
      const el_lon = element.lon ?? (element.center && element.center.lon);
      if (!el_lat || !el_lon) return;

      const tags = element.tags || {};
      const name = tags.name || "Safe Place";

      let type = "hospital"; // Default
      const amenity = (tags.amenity || "").toLowerCase();
      const landuse = (tags.landuse || "").toLowerCase();

      if (amenity === "police" || landuse === "police") {
        type = "police";
      }

      const markerIcon = type === "police" ? policeIcon : hospitalIcon;

      L.marker([el_lat, el_lon], { icon: markerIcon })
        .addTo(poiLayerGroup)
        .bindPopup(`<strong>${name}</strong><br>${type}`);
      count++;
    });

    console.log(`Added ${count} dynamic POIs to the map.`);
  } catch (error) {
    console.error("Error fetching Overpass POIs:", error);
  }
}

// --- 10. Function to save Emergency Contact ---
// Now: uses a prompt fallback (if you have a modal UI, replace the prompt)
async function saveEmergencyContact() {
  try {
    // Try to fetch existing contact
    let existing = null;
    if (currentUserId) {
      try {
        const snap = await getDoc(doc(db, "users", currentUserId));
        if (snap.exists()) existing = snap.data().emergencyContact || null;
      } catch (e) {
        console.warn("Could not fetch existing contact:", e);
      }
    }

    // Ask user (simple prompt for now)
    const input = window.prompt(
      "Enter emergency contact phone number (include country code, e.g. +919876543210):",
      existing || ""
    );
    if (!input) {
      console.log("Emergency contact not provided.");
      return;
    }

    // Save to firestore if user logged in
    if (currentUserId) {
      await setDoc(
        doc(db, "users", currentUserId),
        { emergencyContact: input },
        { merge: true }
      );
      console.log("Emergency contact saved to Firestore:", input);
      alert("Emergency contact saved!");
    } else {
      console.log(
        "User not logged in — cannot save to Firestore. Value:",
        input
      );
      alert(
        "Contact captured locally (not saved server-side because you're not logged in)."
      );
    }
  } catch (error) {
    console.error("saveEmergencyContact error:", error);
    alert("Failed to save emergency contact. Check console.");
  }
}

// --- 11. Main App Function (runs after login) ---
function startApp() {
  // Safety: ensure map click shows risk reliably
  map.off("click");
  map.on("click", (e) => checkAndShowRisk(e.latlng));

  // POI Loading Triggers (user-initiated moves)
  map.off("dragend");
  map.off("zoomend");
  map.on("dragend", fetchDynamicPois);
  map.on("zoomend", fetchDynamicPois);

  // Create test buttons only if container exists
  function createTestButton(hour, label) {
    const container = document.querySelector("#time-test-buttons");
    if (!container) return;
    const button = document.createElement("button");
    button.innerHTML = `<i class="fa-solid fa-clock"></i> ${label}`;
    button.onclick = () => {
      if (currentUserLocation) checkAndShowRisk(currentUserLocation, hour);
      else alert("Please wait for your location to be found.");
    };
    container.appendChild(button);
  }
  createTestButton(9, "9 AM");
  createTestButton(23, "11 PM");

  // Profile / Save Emergency Contact button
  const profileButton = document.querySelector("#profile-button");
  if (profileButton)
    profileButton.addEventListener("click", () => saveEmergencyContact());
  else console.warn("#profile-button not found in DOM.");

  // Logout button with proper signOut handling
  const logoutButton = document.querySelector("#logout-button");
  if (logoutButton) {
    logoutButton.addEventListener("click", async () => {
      try {
        await signOut(auth);
        // redirect to login page (uncomment when you have index.html)
        // window.location.href = "index.html";
        console.log("Signed out successfully.");
        alert("Signed out.");
      } catch (error) {
        console.error("Sign out failed:", error);
        alert("Failed to sign out. Check console.");
      }
    });
  } else {
    console.warn("#logout-button not found in DOM.");
  }

  // VISUAL AI SCAN BUTTON
  const scanButton = document.querySelector("#scan-button");
  const cameraInput = document.querySelector("#camera-input");
  const scanResult = document.querySelector("#scan-result");

  if (scanButton) {
    scanButton.addEventListener("click", () => {
      if (cameraInput) cameraInput.click();
      else alert("Camera input not available.");
    });
  } else {
    console.warn("#scan-button not found in DOM.");
  }

  if (cameraInput) {
    cameraInput.addEventListener("change", async (event) => {
      const file = event.target.files[0];
      if (!file) return;
      if (scanButton) {
        scanButton.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Analyzing...`;
        scanButton.disabled = true;
      }
      const formData = new FormData();
      formData.append("image", file);

      try {
        const response = await fetch("http://127.0.0.1:6001/analyze", {
          method: "POST",
          body: formData,
        });
        if (!response.ok) throw new Error("AI analysis failed.");
        const data = await response.json();
        const color = data.visual_risk === "High Risk" ? "#dc3545" : "#28a745";

        if (scanResult) {
          scanResult.style.display = "block";
          scanResult.innerHTML = `
                        <div style="background: #f8f9fa; padding: 10px; border-radius: 8px; border-left: 4px solid ${color};">
                            <strong>AI Analysis Complete</strong><br>
                            <small>Features: ${data.features_detected.join(
                              ", "
                            )}</small><br>
                            <strong style="color: ${color};">${
            data.visual_risk
          }</strong>
                        </div>`;
        }
      } catch (error) {
        if (scanResult) {
          scanResult.style.display = "block";
          scanResult.innerHTML = `<strong style="color: red;">AI Scan Failed.</strong>`;
        }
        console.error("AI scan error:", error);
        alert("AI scan failed. See console for details.");
      } finally {
        if (scanButton) {
          scanButton.innerHTML = `<i class="fa-solid fa-camera"></i> Scan Surroundings`;
          scanButton.disabled = false;
        }
        cameraInput.value = null;
      }
    });
  } else {
    console.warn("#camera-input not found in DOM.");
  }

  // SOS BUTTON
  const sosButton = document.querySelector("#sos-button");
  if (sosButton) {
    sosButton.addEventListener("click", async () => {
      if (!currentUserLocation) {
        alert("Cannot send SOS. Location not found.");
        return;
      }
      let emergencyContact = "Not set";
      try {
        const docSnap = await getDoc(doc(db, "users", currentUserId));
        if (docSnap.exists() && docSnap.data().emergencyContact) {
          emergencyContact = docSnap.data().emergencyContact;
        } else {
          // Ask user to provide one now (fallback)
          const promptVal = window.prompt(
            "No emergency contact found. Enter number to send SOS to (or Cancel):"
          );
          if (promptVal) {
            emergencyContact = promptVal;
            // Save it
            if (currentUserId) {
              await setDoc(
                doc(db, "users", currentUserId),
                { emergencyContact: promptVal },
                { merge: true }
              );
            }
          } else {
            alert("SOS cancelled (no contact).");
            return;
          }
        }
      } catch (error) {
        console.error("Error getting contact:", error);
      }

      const isConfirmed = window.confirm(
        `SEND SOS ALERT?\n\nThis will send your location to:\n${emergencyContact}\n\nProceed?`
      );
      if (!isConfirmed) {
        console.log("User cancelled SOS.");
        return;
      }

      try {
        const resp = await fetch(`${BACKEND_BASE}/api/sos`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            lat: currentUserLocation.lat,
            lon: currentUserLocation.lng,
            user: auth.currentUser ? auth.currentUser.email : "anonymous",
            contact: emergencyContact,
          }),
        });

        if (!resp.ok) {
          const text = await resp.text();
          console.error("SOS API returned error:", resp.status, text);
          alert("Failed to send SOS. See console for details.");
          return;
        }

        const json = await resp.json();
        console.log("SOS response:", json);
        alert("SOS Alert Sent! Server confirmed receipt.");
      } catch (error) {
        console.error("Error sending SOS:", error);
        alert("Network error sending SOS. Check backend and network.");
      }
    });
  } else {
    console.warn("#sos-button not found in DOM.");
  }

  // --- 12. Start Map Location ---
  map.on("locationfound", onLocationFound);
  map.on("locationerror", onLocationError);
  // Request location once, and set the view when found (or hit error handler)
  map.locate({
    setView: false,
    watch: false,
    maxZoom: 16,
    enableHighAccuracy: true,
  });

  // Add initial status text
  const statusText = document.querySelector("#status-text");
  if (statusText)
    statusText.textContent = "Attempting to find live location...";
}

// --- Placeholders for UI elements that must exist in your HTML ---
// You should have elements with IDs:
// #map, #weather-text, #sunset-text, #time-test-buttons, #profile-button,
// #logout-button, #scan-button, #camera-input (type=file), #scan-result,
// #sos-button, #status-text

// End of file
