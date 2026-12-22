import { useState, useCallback } from 'react'
import { supabase } from './supabase'

export type LocationState = {
city: string
country: string
locationName: string
latitude: number | null
longitude: number | null
granted: boolean
denied: boolean
busy: boolean
}

const REVERSE_GEOCODE_URL = (lat: number, lon: number) =>
	`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lon}&zoom=10&addressdetails=1`

export function useLocationService() {
const [state, setState] = useState<LocationState>({
city: '',
country: '',
locationName: '',
latitude: null,
longitude: null,
granted: false,
denied: false,
busy: false,
})

const savePrivateCoordinates = async (userId: string, latitude: number, longitude: number) => {
await supabase
.from('profile_locations')
.upsert({ user_id: userId, latitude, longitude, updated_at: new Date().toISOString() })
}

const reverseGeocode = async (latitude: number, longitude: number) => {
try {
const response = await fetch(REVERSE_GEOCODE_URL(latitude, longitude), {
headers: { Accept: 'application/json' },
})
if (!response.ok) throw new Error(`geocode failed (${response.status})`)
const data = await response.json()
const address = data?.address || {}
const city =
address.state ||
address.city ||
address.town ||
address.municipality ||
address.county ||
''
const country = address.country || ''
const locationName = city && country ? `${city}, ${country}` : city || country
return { city, country, locationName }
} catch {
return { city: '', country: '', locationName: '' }
}
}
export const saveDatingCityCoordinates = async (
  userId: string,
  city: string,
  country: string
) => {
  if (!city || !country) return null

  try {
    const query = encodeURIComponent(`${city}, ${country}`)

    const response = await fetch(
      https://nominatim.openstreetmap.org/search?format=jsonv2&q=${query}&limit=1,
      { headers: { Accept: 'application/json' } }
    )

    if (!response.ok) throw new Error('City lookup failed')

    const results = await response.json()

    if (!results.length) {
      console.error('No coordinates found for:', city, country)
      return null
    }

    const latitude = Number(results[0].lat)
    const longitude = Number(results[0].lon)

    const { error } = await supabase
      .from('dating_location_coordinates')
      .upsert({
        user_id: userId,
        latitude,
        longitude,
        updated_at: new Date().toISOString()
      })

    if (error) throw error

    return { latitude, longitude }
  } catch (error) {
    console.error('Could not save Dating city coordinates:', error)
    return null
  }
}

const detectLocation = useCallback(async (userId: string) => {
if (!('geolocation' in navigator)) {
setState((s) => ({ ...s, denied: true, busy: false }))
return {
city: '',
country: '',
locationName: '',
latitude: null,
longitude: null,
error: 'Location is not supported on this device',
}
}
setState((s) => ({ ...s, busy: true }))
try {
const position = await new Promise<GeolocationPosition>((resolve, reject) => {
navigator.geolocation.getCurrentPosition(resolve, reject, {
enableHighAccuracy: true,
timeout: 12000,
maximumAge: 60000,
})
})
const { latitude, longitude } = position.coords
await savePrivateCoordinates(userId, latitude, longitude)
const { city, country, locationName } = await reverseGeocode(latitude, longitude)
await saveDatingCityCoordinates(userId, city, country)
await supabase
.from('profiles')
.update({ city, country, location_sharing: city || country ? 'city' : 'off' })
.eq('id', userId)
setState({
city,
country,
locationName,
latitude,
longitude,
granted: true,
denied: false,
busy: false,
})
return { city, country, locationName, latitude, longitude, error: city ? null : 'Could not determine your city' }
} catch (err) {
const denied = err instanceof GeolocationPositionError && err.code === err.PERMISSION_DENIED
setState((s) => ({ ...s, busy: false, denied }))
return {
city: '',
country: '',
locationName: '',
latitude: null,
longitude: null,
error: denied ? 'Location permission was denied' : 'Could not get your location',
}
}
}, [])

const setManualLocation = useCallback(async (userId: string, city: string, country: string) => {
  const locationName = city && country ? ${city}, ${country} : city || country

  await supabase
    .from('profiles')
    .update({ city, country, location_sharing: city || country ? 'city' : 'off' })
    .eq('id', userId)

  let latitude: number | null = null
  let longitude: number | null = null

  if (city && country) {
    try {
      const query = encodeURIComponent(`${city}, ${country}`)
      const response = await fetch(
        https://nominatim.openstreetmap.org/search?format=jsonv2&q=${query}&limit=1,
        { headers: { Accept: 'application/json' } }
      )

      if (!response.ok) throw new Error('Could not find selected city')

      const results = await response.json()

      if (results.length > 0) {
        latitude = Number(results[0].lat)
        longitude = Number(results[0].lon)

        const { error } = await supabase
          .from('dating_location_coordinates')
          .upsert({
            user_id: userId,
            latitude,
            longitude,
            updated_at: new Date().toISOString()
          })

        if (error) throw error
      }
    } catch (error) {
      console.error('Dating location coordinates could not be saved:', error)
    }
  }

  setState((s) => ({
    ...s,
    city,
    country,
    locationName,
    latitude: latitude ?? s.latitude,
    longitude: longitude ?? s.longitude,
    busy: false
  }))
}, [])