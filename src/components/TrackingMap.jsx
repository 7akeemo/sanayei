import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { useLang } from '../LanguageContext.jsx'

const AREA_POINTS = {
  Maadi: [29.9602, 31.2567],
  'Nasr City': [30.0626, 31.2497],
  Zamalek: [30.0588, 31.2285],
  Giza: [30.0131, 31.2089],
  Mohandessin: [30.0481, 31.2045],
  Heliopolis: [30.0877, 31.3334],
  '6th of October': [29.9285, 30.9188],
  Shubra: [30.1136, 31.2459],
  Helwan: [29.8414, 31.3008],
  'المعادي': [29.9602, 31.2567],
  'مدينة نصر': [30.0626, 31.2497],
  'الزمالك': [30.0588, 31.2285],
  'الجيزة': [30.0131, 31.2089],
  'المهندسين': [30.0481, 31.2045],
  'مصر الجديدة': [30.0877, 31.3334],
  'أكتوبر': [29.9285, 30.9188],
  'شبرا': [30.1136, 31.2459],
  'حلوان': [29.8414, 31.3008],
}

const DEFAULT_POINT = [30.0444, 31.2357]

function clientPointOf(area) {
  return AREA_POINTS[area] || DEFAULT_POINT
}

function startPointOf(clientPoint) {
  return [clientPoint[0] + 0.02, clientPoint[1] + 0.02]
}

function startedAtMs(request) {
  const parsed = Date.parse(request.trackingStartedAt || '')
  if (Number.isNaN(parsed)) return Date.now()
  return parsed
}

function positionAt(request, clientPoint, now) {
  const start = startPointOf(clientPoint)
  if (request.trackingStatus === 'arrived') return clientPoint
  const total = (request.trackingEtaMinutes || 30) * 60 * 1000
  const elapsed = now - startedAtMs(request)
  const fraction = total <= 0 ? 1 : Math.max(0, Math.min(elapsed / total, 1))
  return [
    start[0] + (clientPoint[0] - start[0]) * fraction,
    start[1] + (clientPoint[1] - start[1]) * fraction,
  ]
}

function remainingMinutes(request, now) {
  if (request.trackingStatus === 'arrived') return 0
  const total = request.trackingEtaMinutes || 30
  const elapsed = (now - startedAtMs(request)) / 60000
  return Math.max(Math.ceil(total - elapsed), 0)
}

export default function TrackingMap({ request }) {
  const { t } = useLang()
  const mapDivRef = useRef(null)
  const markerRef = useRef(null)
  const [now, setNow] = useState(() => Date.now())

  const clientPoint = clientPointOf(request.area)
  const arrived = request.trackingStatus === 'arrived'
  const craftsmanPoint = positionAt(request, clientPoint, now)
  const remaining = remainingMinutes(request, now)

  useEffect(() => {
    const container = mapDivRef.current
    if (!container) return undefined
    const destination = clientPointOf(request.area)
    const origin = startPointOf(destination)
    const map = L.map(container)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map)
    L.polyline([origin, destination], { color: '#1d4ed8' }).addTo(map)
    L.circleMarker(destination, {
      radius: 8,
      color: '#15803d',
      fillColor: '#22c55e',
      fillOpacity: 0.9,
    }).addTo(map)
    markerRef.current = L.circleMarker(origin, {
      radius: 8,
      color: '#1d4ed8',
      fillColor: '#3b82f6',
      fillOpacity: 0.9,
    }).addTo(map)
    map.fitBounds([origin, destination], { padding: [24, 24] })
    return () => {
      map.remove()
      markerRef.current = null
    }
  }, [request.id, request.area])

  useEffect(() => {
    if (arrived) return undefined
    const timer = setInterval(() => setNow(Date.now()), 3000)
    return () => clearInterval(timer)
  }, [arrived])

  useEffect(() => {
    const marker = markerRef.current
    if (marker) marker.setLatLng(craftsmanPoint)
  }, [craftsmanPoint])

  return (
    <div className="tracking-box">
      <h4>{t('tracking.title')}</h4>
      <div className="tracking-map" ref={mapDivRef} dir="ltr" />
      <p className="tracking-status">
        {arrived
          ? t('tracking.arrived')
          : t('tracking.onWay') +
            ' — ' +
            t('tracking.etaIn') +
            ' ' +
            remaining +
            ' ' +
            t('tracking.minutes')}
      </p>
      <p className="muted">{t('tracking.demoNote')}</p>
    </div>
  )
}
