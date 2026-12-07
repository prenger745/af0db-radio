'use client';

// Color follows the label, not the number: GOOD (7+) is always green, FAIR
// (5-6) always amber, POOR/BLACKOUT always red. The old >=8 green threshold
// made 7/10 GOOD render amber while 8/10 GOOD rendered green.
const getScoreColor = (score: number) => {
    if (score >= 7) return 'txt-neon-green';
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

// Scores are passed in from the page, derived from the same HamQSL band
// ratings the Solar card's band rows show, so the index can never disagree
// with them. Renders as plain rows inside the Solar card — no nested panel,
// no extra headers, no forecast table.
export default function BandConditionDashboard({ highScore, midScore, lowScore }: {
    highScore: number; midScore: number; lowScore: number
}) {
    return (
        <>
            <div style={{ color: "#ffaa00", fontSize: "0.7rem", fontWeight: "700", borderTop: "1px dashed rgba(0, 255, 102, 0.15)", paddingTop: "0.75rem", paddingBottom: "0.25rem", textTransform: "uppercase", letterSpacing: "0.08em" }}>Band Condition Index [1-10]</div>
            <div className="data-row"><span className="data-label">HIGH (10m-15m)</span><span className={`data-value ${getScoreColor(highScore)}`}>{highScore}/10 // {getScoreLabel(highScore)}</span></div>
            <div className="data-row"><span className="data-label">MID (17m-20m)</span><span className={`data-value ${getScoreColor(midScore)}`}>{midScore}/10 // {getScoreLabel(midScore)}</span></div>
            <div className="data-row"><span className="data-label">LOW (40m-160m)</span><span className={`data-value ${getScoreColor(lowScore)}`}>{lowScore}/10 // {getScoreLabel(lowScore)}</span></div>
        </>
    );
}
