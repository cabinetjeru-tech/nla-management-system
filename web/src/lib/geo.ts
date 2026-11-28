export function positionTelephone(): Promise<{ latitude: number; longitude: number; precisionM: number; horodatage: string }> {
  return new Promise((resolve, reject) => {
    if (!window.isSecureContext) {
      reject(new Error("Le navigateur n'autorise la localisation qu'en connexion sécurisée : ouvrez l'adresse « https://… » affichée dans « Accès téléphones » (acceptez l'avertissement de certificat), ou saisissez la position manuellement."));
      return;
    }
    if (!navigator.geolocation) { reject(new Error("Localisation non disponible sur cet appareil")); return; }
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ latitude: p.coords.latitude, longitude: p.coords.longitude, precisionM: Math.round(p.coords.accuracy), horodatage: new Date(p.timestamp).toISOString() }),
      (e) => reject(new Error(e.code === 1 ? "Autorisation de localisation refusée" : e.code === 3 ? "Délai dépassé : réessayez à l'extérieur" : "Position indisponible")),
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 },
    );
  });
}
