"use client";
import { useEffect, useRef, useState } from "react";
import maplibregl, {
  Map as MapType,
  Marker,
  type GeoJSONSource,
} from "maplibre-gl";
import type { Point } from "@/lib/types";

export default function Map({
  points,
  selected,
  onSelect,
  history = false,
  dark = false,
  viewKey,
}: {
  points: Point[];
  selected?: string;
  onSelect?: (id: string) => void;
  history?: boolean;
  dark?: boolean;
  viewKey?: string;
}) {
  const host = useRef<HTMLDivElement>(null),
    map = useRef<MapType | null>(null),
    markers = useRef(
      new globalThis.Map<
        string,
        { marker: Marker; longitude: number; latitude: number }
      >(),
    ),
    fitted = useRef<string | null>(null),
    ready = useRef(false),
    routeCoordinates = useRef("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!host.current) return;
    try {
      const m = new maplibregl.Map({
        container: host.current,
        style: "https://tiles.openfreemap.org/styles/liberty",
        center: [106.7, 10.78],
        zoom: 11,
        attributionControl: { compact: true },
      });
      map.current = m;
      m.addControl(new maplibregl.NavigationControl(), "top-right");
      m.on("error", () =>
        setError("Không tải được một phần bản đồ. Kiểm tra kết nối mạng."),
      );
      m.on("load", () => {
        ready.current = true;
        setError("");
      });
      const activeMarkers = markers.current;
      return () => {
        activeMarkers.forEach(({ marker }) => marker.remove());
        activeMarkers.clear();
        fitted.current = null;
        ready.current = false;
        routeCoordinates.current = "";
        m.remove();
        map.current = null;
      };
    } catch {
      setError(
        "Trình duyệt chưa hỗ trợ bản đồ WebGL. Bạn vẫn có thể xem tọa độ bên dưới.",
      );
    }
  }, []);

  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const render = () => {
      if (map.current !== m) return;
      const active = new Set<string>();
      const bounds = new maplibregl.LngLatBounds();
      points.forEach((p, i) => {
        const key = history
          ? p.id || `${p.device_id}:${p.recorded_at}:${i}`
          : p.device_id;
        active.add(key);
        let entry = markers.current.get(key);
        if (!entry) {
          const el = document.createElement("button");
          el.type = "button";
          const marker = new maplibregl.Marker({ element: el })
            .setLngLat([p.longitude, p.latitude])
            .addTo(m);
          entry = { marker, longitude: p.longitude, latitude: p.latitude };
          markers.current.set(key, entry);
        } else if (
          entry.longitude !== p.longitude ||
          entry.latitude !== p.latitude
        ) {
          entry.marker.setLngLat([p.longitude, p.latitude]);
          entry.longitude = p.longitude;
          entry.latitude = p.latitude;
        }
        const el = entry.marker.getElement();
        el.className =
          "real-marker" + (p.device_id === selected ? " selected" : "");
        const label = String(i + 1);
        if (el.textContent !== label) el.textContent = label;
        el.setAttribute("aria-label", `Xem vị trí ${i + 1}`);
        el.setAttribute("aria-pressed", String(p.device_id === selected));
        el.onclick = () => onSelect?.(p.device_id);
        bounds.extend([p.longitude, p.latitude]);
      });
      // Remove only points that disappeared, including revoked sharing permissions.
      markers.current.forEach(({ marker }, key) => {
        if (!active.has(key)) {
          marker.remove();
          markers.current.delete(key);
        }
      });
      if (history) {
        const coordinates = points.map((p) => [p.longitude, p.latitude]);
        const stamp = JSON.stringify(coordinates);
        if (stamp !== routeCoordinates.current) {
          const data = {
            type: "FeatureCollection" as const,
            features:
              points.length > 1
                ? [
                    {
                      type: "Feature" as const,
                      properties: {},
                      geometry: { type: "LineString" as const, coordinates },
                    },
                  ]
                : [],
          };
          const source = m.getSource("journey") as GeoJSONSource | undefined;
          if (source) source.setData(data);
          else if (points.length > 1) {
            m.addSource("journey", { type: "geojson", data });
            m.addLayer({
              id: "journey",
              type: "line",
              source: "journey",
              paint: {
                "line-color": "#a32c24",
                "line-width": 4,
                "line-dasharray": [2, 2],
              },
            });
          }
          routeCoordinates.current = stamp;
        }
      } else if (m.getSource("journey")) {
        if (m.getLayer("journey")) m.removeLayer("journey");
        m.removeSource("journey");
        routeCoordinates.current = "";
      }
      // Data refreshes preserve the camera; only a deliberate selection/context changes it.
      const fitKey = viewKey || selected || "all";
      if (points.length && fitted.current !== fitKey) {
        m.fitBounds(bounds, {
          padding: 70,
          maxZoom: 15,
          duration: window.matchMedia("(prefers-reduced-motion: reduce)")
            .matches
            ? 0
            : 500,
        });
        fitted.current = fitKey;
      }
    };
    if (ready.current) render();
    else m.once("load", render);
    return () => {
      m.off("load", render);
    };
  }, [points, selected, onSelect, history, viewKey]);

  return (
    <div className={"live-map" + (dark ? " map-dark" : "")}>
      <div
        ref={host}
        className="map-host"
        aria-label="Bản đồ vị trí gia đình"
      />
      {error && (
        <div className="map-error" role="status">
          {error}
        </div>
      )}
    </div>
  );
}
