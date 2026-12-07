'use client';

// 1-to-10 Scoring Algorithm
const getBandScore = (bandGroup: 'high' | 'mid' | 'low', sfi: number, kIndex: number, aIndex: number, solarWind: number, isNight: boolean) => {
    let score = 5;

    if (bandGroup === 'high') { // 10m, 12m, 15m
        score = 5;
        if (sfi > 160) score += 3;
        else if (sfi > 130) score += 2;
        else if (sfi > 100) score += 1;
        else if (sfi < 80) score -= 2;

        if (kIndex >= 5) score -= 3;
        else if (kIndex >= 4) score -= 1;
        if (solarWind > 600) score -= 1;
    }
    else if (bandGroup === 'mid') { // 17m, 20m
        score = 6;
        if (sfi > 110) score += 1;
        if (kIndex >= 6) score -= 4;
        else if (kIndex >= 4) score -= 1;
        if (solarWind > 600) score -= 1;
    }
    else { // 40m, 80m, 160m
        score = isNight ? 7 : 4; // Night is naturally better for low bands
        if (kIndex <= 1 && isNight) score += 2; // Exceptional quiet night DX bonus
        if (kIndex >= 4) score -= 3;
        if (kIndex >= 6) score -= 5;
        if (aIndex > 20) score -= 1;
        if (solarWind > 500) score -= 1;
    }

    return Math.max(1, Math.min(10, Math.round(score)));
};

const getScoreColor = (score: number) => {
    if (score >= 8) return 'txt-neon-green';
    if (score >= 5) return 'txt-solar-amber';
    return 'rst-r-box';
};

const getScoreLabel = (score: number) => {
    if (score >= 9) return 'OPTIMAL';
    if (score >= 7) return 'GOOD';
    if (score >= 5) return 'FAIR';
    if (score >= 3) return 'POOR';
    return 'BLACKOUT';
};

// Renders as plain rows inside the Solar card — no nested panel, no extra
// headers, no forecast table. Uses the card's own data-row classes so the
// card keeps its flat format. (The 10-day forecast table is left out: it
// made the Solar card tower over the other columns.)
export default function BandConditionDashboard({ sfi, kIndex, aIndex, solarWind, isNight }: {
    sfi: number; kIndex: number; aIndex: number; solarWind: string | number; isNight: boolean
}) {
    const windVal = parseFloat(String(solarWind)) || 400;
    const highScore = getBandScore('high', sfi, kIndex, aIndex, windVal, isNight);
    const midScore = getBandScore('mid', sfi, kIndex, aIndex, windVal, isNight);
    const lowScore = getBandScore('low', sfi, kIndex, aIndex, windVal, isNight);

    return (
        <>
            <div style={{ color: "#ffaa00", fontSize: "0.7rem", fontWeight: "700", borderTop: "1px dashed rgba(0, 255, 102, 0.15)", paddingTop: "0.75rem", paddingBottom: "0.25rem", textTransform: "uppercase", letterSpacing: "0.08em" }}>Band Condition Index [1-10]</div>
            <div className="data-row"><span className="data-label">HIGH (10m-15m)</span><span className={`data-value ${getScoreColor(highScore)}`}>{highScore}/10 // {getScoreLabel(highScore)}</span></div>
            <div className="data-row"><span className="data-label">MID (17m-20m)</span><span className={`data-value ${getScoreColor(midScore)}`}>{midScore}/10 // {getScoreLabel(midScore)}</span></div>
            <div className="data-row"><span className="data-label">LOW (40m-160m)</span><span className={`data-value ${getScoreColor(lowScore)}`}>{lowScore}/10 // {getScoreLabel(lowScore)}</span></div>
        </>
    );
}
