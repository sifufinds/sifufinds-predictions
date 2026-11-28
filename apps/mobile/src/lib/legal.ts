export const LEGAL: Record<string, { title: string; body: string }> = {
  'responsible-gambling': {
    title: 'Responsible gambling',
    body: `SifuFinds is for adults only (18+, or the legal age in your country if higher).

Our predictions are statistical estimates. Even a 70% probability loses three times out of ten. No prediction, accumulator or "value" selection is guaranteed.

Keep gambling safe:
• Set a budget and time limit before you start, and stick to them.
• Never chase losses or bet with money you need for bills, rent or food.
• Don't bet when stressed, upset or under the influence.
• Use deposit limits, time-outs and self-exclusion tools offered by your bookmaker.

If gambling stops being fun, get free, confidential help:
• BeGambleAware (UK): begambleaware.org · 0808 8020 133
• GamCare: gamcare.org.uk
• Gamblers Anonymous: gamblersanonymous.org
• Gambling Therapy (worldwide, multilingual): gamblingtherapy.org

You can contact us at help@sifufinds.com.`,
  },
  methodology: {
    title: 'How our predictions work',
    body: `Every probability comes from deterministic statistical models, never from an AI chatbot guessing.

Football: a Dixon–Coles adjusted Poisson model estimates each team's attacking and defensive strength from recent results, weighted towards recent matches and blended with expected goals (xG) where available. Home advantage, rest days and fixture congestion are considered, and team news is shown alongside.

Other sports: points-based sports use a scoring-rate model; head-to-head sports use Elo ratings.

Fair odds = 1 ÷ probability. Expected value compares our probability with the best bookmaker price available to you. Bookmaker margins are removed before comparing.

Confidence reflects data quality and how well-calibrated the model has been historically. If data is insufficient, we do not publish a prediction.

Accumulators account for correlation: selections from the same match cannot be combined, and legs from the same competition and day are adjusted.

Published predictions are permanent. If new information changes a prediction before kick-off, a new version is published and the original stays visible. All results, including losses, are shown on the Results & performance page.

AI assistance may be used to phrase explanations, but every number comes from the model.`,
  },
  terms: {
    title: 'Terms of use',
    body: `By using SifuFinds Sports Predictions you agree to these terms.

1. Eligibility. You must be at least 18, or the legal gambling age in your country if higher, and provide accurate registration details.
2. Information only. Predictions, statistics and odds are provided for information and entertainment. They are not financial advice and are not guaranteed. You are solely responsible for any bets you place.
3. No bookmaking. SifuFinds does not accept bets. Links take you to third-party bookmakers whose terms apply.
4. Odds and data. Odds and statistics come from third-party providers, can be delayed or inaccurate, and must be confirmed with the bookmaker.
5. Local law. You must only use bookmakers that are legal where you live. We hide bookmakers in countries where we know online betting is prohibited, but you are responsible for complying with local law.
6. Accounts. Keep your password secure. We may suspend accounts that abuse the service, scrape data or misrepresent age.
7. Changes. We may update the service and these terms; material changes will be notified in the app.

Contact: legal@sifufinds.com`,
  },
  privacy: {
    title: 'Privacy policy',
    body: `We collect: your name, email, country, date of birth and consent choices; app preferences, favourites and saved items; device push tokens; and pseudonymous usage events (including affiliate link clicks with a hashed IP address).

Why: to verify age and eligibility, show bookmakers available in your country, deliver predictions and notifications, measure performance and earn affiliate commission.

Legal bases: contract (providing the service), legal obligation (age checks), legitimate interests (security, analytics) and consent (marketing notifications, which you can withdraw at any time).

Sharing: our infrastructure providers (Supabase for database and authentication, Expo for push notifications) process data on our behalf. Bookmakers receive only a tracking reference when you click an affiliate link, never your name or email. We do not sell personal data.

Retention: account data is kept while your account is active. Usage logs are minimised and deleted on a rolling basis.

Your rights: access, correction, export and deletion are available in Account & privacy, or by emailing privacy@sifufinds.com. You may complain to your data protection authority.`,
  },
  'affiliate-disclosure': {
    title: 'Affiliate disclosure',
    body: `SifuFinds is free because we earn commission from some bookmakers when you sign up or play through our links.

Commission never changes our predictions. Probabilities are produced by the model before bookmaker prices are compared, and the "best odds" shown is simply the highest price available in your country, whether or not we have a commercial relationship with that bookmaker.

Paid placements are always labelled "Sponsored" or "Featured". Bookmaker offers are subject to the bookmaker's terms and conditions; always read them before signing up.`,
  },
  advertising: {
    title: 'Advertising policy',
    body: `Sponsored content is always clearly labelled. Advertisers cannot buy predictions, change probabilities or remove results.

We only show gambling advertising to verified adult users and never in countries where online betting is prohibited. Ads must not target vulnerable people, suggest gambling is a solution to financial problems, or make misleading claims.

Advertising enquiries: advertise@sifufinds.com`,
  },
};
