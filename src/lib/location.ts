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

// Save private GPS coordinates
const savePrivateCoordinates = async (
  userId: string,
  latitude: number,
  longitude: number
) => {
  const { error } = await supabase
    .from('profile_locations')
    .upsert({
      user_id: userId,
      latitude,
      longitude,
      updated_at: new Date().toISOString()
    })

  if (error) throw error
}

// Save dating city coordinates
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
    console.error(
      'Could not save Dating city coordinates:',
      error
    )
    return null
  }
}

// Convert GPS coordinates into city and country
const reverseGeocode = async (
  latitude: number,
  longitude: number
) => {
  try {
   const response = await fetch(
`https://nominatim.openstreetmap.org/search?format=jsonv2&q=${query}&limit=1`,
{ headers: { Accept: 'application/json' } }
)

    if (!response.ok) {
      throw new Error(`Geocode failed (${response.status})`)
    }

    const data = await response.json()
    const address = data?.address ?? {}

    const city =
      address.city ??
      address.town ??
      address.municipality ??
      address.village ??
      address.county ??
      address.state ??
      ''

    const country = address.country ?? ''

    const locationName =
      city && country
        ? ${city}, ${country}
        : city || country

    return { city, country, locationName }
  } catch (error) {
    console.error('Reverse geocoding failed:', error)

    return {
      city: '',
      country: '',
      locationName: ''
    }
  }
}

// Main React location service
export function useLocationService() {
  const [state, setState] = useState<LocationState>({
    city: '',
    country: '',
    locationName: '',
    latitude: null,
    longitude: null,
    granted: false,
    denied: false,
    busy: false
  })

  // Detect current GPS location
  const detectLocation = useCallback(
    async (userId: string) => {
      if (
        typeof navigator === 'undefined' ||
        !('geolocation' in navigator)
      ) {
        setState((s) => ({
          ...s,
          denied: true,
          busy: false
        }))

        return {
          city: '',
          country: '',
          locationName: '',
          latitude: null,
          longitude: null,
          error: 'Location is not supported on this device'
        }
      }

      setState((s) => ({ ...s, busy: true }))

      try {
        const position =
          await new Promise<GeolocationPosition>(
            (resolve, reject) => {
              navigator.geolocation.getCurrentPosition(
                resolve,
                reject,
                {
                  enableHighAccuracy: true,
                  timeout: 12000,
                  maximumAge: 60000
                }
              )
            }
          )

        const { latitude, longitude } = position.coords

        await savePrivateCoordinates(
          userId,
          latitude,
          longitude
        )

        const {
          city,
          country,
          locationName
        } = await reverseGeocode(latitude, longitude)

        await saveDatingCityCoordinates(
          userId,
          city,
          country
        )

        const { error } = await supabase
          .from('profiles')
          .update({
            city,
            country,
            location_sharing:
              city && country ? 'city' : 'off'
          })
          .eq('id', userId)

        if (error) throw error

        setState({
          city,
          country,
          locationName,
          latitude,
          longitude,
          granted: true,
          denied: false,
          busy: false
        })

        return {
          city,
          country,
          locationName,
          latitude,
          longitude,
          error: city ? null : 'Could not determine your city'
        }
      } catch (err) {
        const denied =
          typeof GeolocationPositionError !== 'undefined' &&
          err instanceof GeolocationPositionError &&
          err.code === err.PERMISSION_DENIED

        console.error('Location detection failed:', err)

        setState((s) => ({
          ...s,
          busy: false,
          denied
        }))

        return {
          city: '',
          country: '',
          locationName: '',
          latitude: null,
          longitude: null,
          error: denied
            ? 'Location permission was denied'
            : 'Could not get your location'
        }
      }
    },
    []
  )

  // Set location manually
  const setManualLocation = useCallback(
    async (
      userId: string,
      city: string,
      country: string
    ) => {
      setState((s) => ({ ...s, busy: true }))

      try {
        const locationName =
          city && country
            ? ${city}, ${country}
            : city || country

        const { error } = await supabase
          .from('profiles')
          .update({
            city,
            country,
            location_sharing:
              city && country ? 'city' : 'off'
          })
          .eq('id', userId)

        if (error) throw error

        let latitude: number | null = null
        let longitude: number | null = null

        if (city && country) {
          const coordinates =
            await saveDatingCityCoordinates(
              userId,
              city,
              country
            )

          if (coordinates) {
            latitude = coordinates.latitude
            longitude = coordinates.longitude
          }
        }

        setState((s) => ({
          ...s,
          city,
          country,
          locationName,
          latitude,
          longitude,
          granted: false,
          denied: false,
          busy: false
        }))

        return {
          city,
          country,
          locationName,
          latitude,
          longitude,
          error: null
        }
      } catch (error) {
        console.error('Manual location update failed:', error)

        setState((s) => ({
          ...s,
          busy: false
        }))

        return {
          city,
          country,
          locationName: '',
          latitude: null,
          longitude: null,
          error: 'Could not save selected location'
        }
      }
    },
    []
  )

  return {
    state,
    detectLocation,
    setManualLocation
  }
}