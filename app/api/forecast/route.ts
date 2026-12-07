export async function GET() {
  try {
    // Fetch official NOAA 27-day outlook (cached for 1 hour).
    // NOTE: the old 27-day-forecast.txt URL 404s now; the live file is 27-day-outlook.txt.
    const res = await fetch('https://services.swpc.noaa.gov/text/27-day-outlook.txt', {
      next: { revalidate: 3600 }
    });
    if (!res.ok) throw new Error(`NOAA outlook returned status: ${res.status}`);
    const text = await res.text();
    const lines = text.split('\n');
    const forecast = [];
    
    for (const line of lines) {
      // Skip comments and empty lines
      if (line.startsWith('#') || !line.trim()) continue;
      
      // Format: "YYYY MMM DD  SFI  A  Kp" — only accept lines starting with a 4-digit year
      // so an HTML error page can never parse into junk forecast rows.
      const parts = line.trim().split(/\s+/);
      if (parts.length >= 5 && /^\d{4}$/.test(parts[0])) {
        const dateStr = `${parts[0]} ${parts[1]} ${parts[2]}`;
        const sfi = parseInt(parts[3]) || 70;
        const aIndex = parseInt(parts[4]) || 10;
        
        forecast.push({ date: dateStr, sfi, aIndex });
        
        if (forecast.length === 10) break; // We only need the next 10 days
      }
    }
    
    return Response.json(forecast);
  } catch (error) {
    console.error("Forecast fetch error:", error);
    return Response.json({ error: "Failed to fetch forecast" }, { status: 500 });
  }
}
