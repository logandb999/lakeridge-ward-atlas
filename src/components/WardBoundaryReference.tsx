import { useEffect } from 'react';
import { useMap, useMapsLibrary } from '@vis.gl/react-google-maps';
import { WARD_BOUNDARY_REFERENCE } from '../data/wardResidentialAddresses';

export function WardBoundaryReference() {
  const map = useMap();
  const maps = useMapsLibrary('maps');
  useEffect(() => {
    if (!map || !maps) return;
    const outline = new maps.Polygon({ map,
      paths: WARD_BOUNDARY_REFERENCE.map(([lng, lat]) => ({ lng, lat })),
      strokeColor: '#0284c7', strokeOpacity: 0.8, strokeWeight: 3,
      fillOpacity: 0, clickable: false,
    });
    return () => outline.setMap(null);
  }, [map, maps]);
  return null;
}
