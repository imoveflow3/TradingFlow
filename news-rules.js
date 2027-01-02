// News classification and impact mapping.
//
// Shared by tools/news-build.mjs (the scheduled aggregator) and news.html.
//
// WHAT THIS IS: a keyword rule engine. Each rule names phrases, the theme they
// belong to, and which instruments and sectors historically move which way on
// that kind of news, with the reason. A headline can match several rules, and
// their impacts are summed per instrument.
//
// WHAT THIS IS NOT: comprehension. It matches words, so it cannot read
// negation, sarcasm, or "rate cut hopes fade" meaning the opposite of "rate
// cut". Every impact is a prior about that category of news, not a prediction
// about this article. The page says so, and the strength of a read is reported
// so a single loose match never looks like a consensus.

export const THEMES = {
  RATES:       { label: 'Central Banks & Rates', icon: '🏦', blurb: 'Policy rates set the price of money everywhere else.' },
  INFLATION:   { label: 'Inflation',             icon: '🔥', blurb: 'Drives what central banks do next.' },
  JOBS:        { label: 'Jobs & Growth',         icon: '👷', blurb: 'Strong labour data delays cuts; weak data brings them forward.' },
  DOLLAR:      { label: 'The Dollar',            icon: '💵', blurb: 'One side of nearly every trade on this site.' },
  ENERGY:      { label: 'Energy & Commodities',  icon: '🛢️', blurb: 'Feeds into inflation and into margins.' },
  GEOPOLITICS: { label: 'Geopolitics',           icon: '🌍', blurb: 'Moves capital to safety first and asks questions later.' },
  TRADE:       { label: 'Trade & Tariffs',       icon: '📦', blurb: 'Reprices supply chains and import-heavy margins.' },
  CREDIT:      { label: 'Credit & Debt',         icon: '🧾', blurb: 'Where stress shows up before it reaches equities.' },
  CRYPTO:      { label: 'Crypto',                icon: '₿',  blurb: 'Trades as the high-beta end of risk appetite.' },
  EARNINGS:    { label: 'Earnings & Corporate',  icon: '📊', blurb: 'Company-level, but guidance moves whole sectors.' },
  AI:          { label: 'AI & Semis',            icon: '🤖', blurb: 'The current concentration risk in the index.' },
  CHINA:       { label: 'China',                 icon: '🇨🇳', blurb: 'Sets the bid for industrial commodities and AUD.' },
};

// Instruments the site already tracks, so an impact is clickable through to a scan.
export const INSTRUMENTS = {
  '^GSPC':     { disp: 'SPX',     name: 'S&P 500' },
  '^NDX':      { disp: 'NDX',     name: 'Nasdaq-100' },
  'DX-Y.NYB':  { disp: 'DXY',     name: 'US Dollar Index' },
  '^TNX':      { disp: '10Y',     name: '10-Year Treasury Yield' },
  '^VIX':      { disp: 'VIX',     name: 'Volatility Index' },
  'GC=F':      { disp: 'GOLD',    name: 'Gold' },
  'SI=F':      { disp: 'SILVER',  name: 'Silver' },
  'CL=F':      { disp: 'OIL',     name: 'Crude Oil' },
  'NG=F':      { disp: 'NATGAS',  name: 'Natural Gas' },
  'BTC-USD':   { disp: 'BTC',     name: 'Bitcoin' },
  'EURUSD=X':  { disp: 'EUR/USD', name: 'Euro / Dollar' },
  'USDJPY=X':  { disp: 'USD/JPY', name: 'Dollar / Yen' },
  'GBPUSD=X':  { disp: 'GBP/USD', name: 'Pound / Dollar' },
  'AUDUSD=X':  { disp: 'AUD/USD', name: 'Aussie / Dollar' },
};

// Sector names match the universe in picks.html so affected stocks can be listed.
export const SECTORS = [
  'Software', 'Technology', 'AI / Data', 'Financials', 'Fintech', 'EV / Auto',
  'Healthcare', 'E-Commerce', 'Streaming', 'Gaming', 'Energy', 'Defense',
  'Cons. Disc.', 'Apps', 'Telecom', 'Social Media', 'Comm. Svcs.', 'Retail',
  'Cons. Staples',
];

// dir: +1 = this kind of news is usually a tailwind, -1 = usually a headwind.
export const RULES = [
  {
    id: 'rate-cut', theme: 'RATES', weight: 3,
    match: [/\brate cuts?\b/i, /\bcuts? (?:interest )?rates?\b/i, /\bdovish\b/i, /\beasing cycle\b/i, /\blowers? rates?\b/i],
    why: 'Cheaper money lifts the value of future earnings most for long-duration growth names, and a lower rate advantage weakens the dollar.',
    instruments: [['^GSPC', 1], ['^NDX', 1], ['GC=F', 1], ['BTC-USD', 1], ['DX-Y.NYB', -1], ['^TNX', -1]],
    sectors: [['Software', 1], ['AI / Data', 1], ['Fintech', 1], ['EV / Auto', 1], ['Financials', -1]],
    sectorWhy: 'Banks earn less on the spread between deposits and loans when rates fall.',
  },
  {
    id: 'rate-hike', theme: 'RATES', weight: 3,
    match: [/\brate hikes?\b/i, /\braises? (?:interest )?rates?\b/i, /\bhawkish\b/i, /\btighten(?:ing)?\b/i, /\bhigher for longer\b/i],
    why: 'Tighter policy raises the discount rate on future earnings and pulls capital toward the currency paying more.',
    instruments: [['^GSPC', -1], ['^NDX', -1], ['GC=F', -1], ['BTC-USD', -1], ['DX-Y.NYB', 1], ['^TNX', 1]],
    sectors: [['Software', -1], ['AI / Data', -1], ['EV / Auto', -1], ['Cons. Disc.', -1], ['Financials', 1]],
  },
  {
    id: 'cb-hold', theme: 'RATES', weight: 1,
    match: [/\bholds? rates?\b/i, /\bleaves? rates? unchanged\b/i, /\bon hold\b/i, /\bno change (?:in|to) rates?\b/i],
    why: 'A hold removes a catalyst; the market trades the tone of the statement rather than the decision.',
    instruments: [],
    sectors: [],
  },
  {
    id: 'inflation-hot', theme: 'INFLATION', weight: 3,
    match: [/inflation (?:rose|rises|jumps?|accelerat\w+|beats?|hotter|higher)/i, /\bcpi\b.{0,24}(?:rose|rises|jumps?|beats?|higher|hot)/i, /\bprice pressures?\b/i, /\bsticky inflation\b/i],
    why: 'Hot prints push rate cuts further out, which lifts yields and the dollar and pressures equities.',
    instruments: [['^TNX', 1], ['DX-Y.NYB', 1], ['^GSPC', -1], ['^NDX', -1], ['^VIX', 1]],
    sectors: [['Software', -1], ['Cons. Disc.', -1], ['Retail', -1], ['Energy', 1]],
  },
  {
    id: 'inflation-cool', theme: 'INFLATION', weight: 3,
    match: [/inflation (?:fell|falls|eas\w+|cool\w+|slow\w+|misses?)/i, /\bcpi\b.{0,24}(?:fell|falls|cool\w+|eas\w+|misses?|lower)/i, /\bdisinflation\b/i],
    why: 'Cooling prices bring rate cuts forward — the single most reliable tailwind for long-duration equities.',
    instruments: [['^GSPC', 1], ['^NDX', 1], ['^TNX', -1], ['DX-Y.NYB', -1], ['GC=F', 1], ['^VIX', -1]],
    sectors: [['Software', 1], ['AI / Data', 1], ['Cons. Disc.', 1], ['Fintech', 1]],
  },
  {
    id: 'jobs-strong', theme: 'JOBS', weight: 2,
    match: [/payrolls?.{0,24}(?:beat|rose|jump\w*|strong|surge\w*)/i, /\bjobless claims? (?:fell|falls|drop\w*)/i, /unemployment.{0,20}(?:fell|falls|drop\w*)/i, /\bhot labou?r market\b/i],
    why: 'A strong labour market lets a central bank stay restrictive for longer.',
    instruments: [['DX-Y.NYB', 1], ['^TNX', 1], ['GC=F', -1]],
    sectors: [['Cons. Disc.', 1], ['Retail', 1]],
  },
  {
    id: 'jobs-weak', theme: 'JOBS', weight: 2,
    match: [/payrolls?.{0,24}(?:miss\w*|fell|falls|weak\w*|disappoint\w*)/i, /\b(?:layoffs?|job cuts?)\b(?!.{0,8}\b(?:fell|fall|drop|eas))/i, /\bjobless claims? (?:rose|rise|jump\w*|surge\w*)/i, /\brecession\b/i],
    why: 'Weak labour data brings cuts forward but also threatens earnings — bonds rally, equities are torn.',
    instruments: [['^TNX', -1], ['GC=F', 1], ['^VIX', 1], ['^GSPC', -1]],
    sectors: [['Cons. Disc.', -1], ['Retail', -1], ['Cons. Staples', 1], ['Healthcare', 1]],
    sectorWhy: 'Staples and healthcare are where money hides when growth is in doubt — people buy food and medicine in any economy.',
  },
  {
    id: 'dollar-strong', theme: 'DOLLAR', weight: 2,
    match: [/\b(?:strong|stronger|firmer|surging) dollar\b/i, /dollar (?:rose|rises|jumps?|climbs?|surges?|strengthens?|rallies)/i, /\bdollar at .{0,16}high\b/i],
    why: 'A rising dollar cuts the overseas earnings of US multinationals and prices commodities out of reach for non-dollar buyers.',
    instruments: [['DX-Y.NYB', 1], ['GC=F', -1], ['SI=F', -1], ['CL=F', -1], ['EURUSD=X', -1], ['GBPUSD=X', -1], ['AUDUSD=X', -1]],
    sectors: [['Technology', -1], ['Cons. Staples', -1]],
    sectorWhy: 'Both sectors earn a large share of revenue abroad, which converts back into fewer dollars.',
  },
  {
    id: 'dollar-weak', theme: 'DOLLAR', weight: 2,
    match: [/\b(?:weak|weaker|softer|falling|sliding) dollar\b/i, /dollar (?:fell|falls|slid|slides|drops?|weakens?|retreats?)/i],
    why: 'A falling dollar flatters US overseas earnings and makes dollar-priced commodities cheaper for the rest of the world.',
    instruments: [['DX-Y.NYB', -1], ['GC=F', 1], ['SI=F', 1], ['CL=F', 1], ['EURUSD=X', 1], ['GBPUSD=X', 1], ['AUDUSD=X', 1]],
    sectors: [['Technology', 1], ['Energy', 1]],
  },
  {
    id: 'risk-off', theme: 'GEOPOLITICS', weight: 3,
    match: [/\brisk-?off\b/i, /\bsafe ?haven\b/i, /\bflight to (?:safety|quality)\b/i, /\b(?:stocks|equities|wall street|s&p 500|nasdaq|markets)\b.{0,40}\b(?:sell-?off|plunge[sd]?|slump\w*|tumbl\w*)\b/i, /\b(?:stock|market|equity) (?:sell-?off|slump|rout|turmoil)\b/i, /\bmarket panic\b/i],
    why: 'When capital runs for cover it buys dollars, Treasuries, gold and yen, and sells everything with beta.',
    instruments: [['^VIX', 1], ['GC=F', 1], ['DX-Y.NYB', 1], ['^TNX', -1], ['^GSPC', -1], ['^NDX', -1], ['BTC-USD', -1], ['USDJPY=X', -1]],
    sectors: [['Software', -1], ['AI / Data', -1], ['Gaming', -1], ['Cons. Disc.', -1], ['Defense', 1], ['Cons. Staples', 1]],
  },
  {
    id: 'risk-on', theme: 'GEOPOLITICS', weight: 2,
    match: [/\brisk-?on\b/i, /\b(?:stocks|equities|wall street|s&p 500|nasdaq|markets)\b.{0,40}\b(?:rall(?:y|ies|ied)|record highs?|surges?|soars?|optimism)\b/i, /\bceasefire\b/i, /\bpeace deal\b/i],
    why: 'Appetite for risk sends money out of safety and into equities and crypto.',
    instruments: [['^GSPC', 1], ['^NDX', 1], ['BTC-USD', 1], ['^VIX', -1], ['GC=F', -1]],
    sectors: [['Software', 1], ['AI / Data', 1], ['Gaming', 1], ['Cons. Disc.', 1], ['Defense', -1]],
  },
  {
    id: 'war', theme: 'GEOPOLITICS', weight: 3,
    match: [/\bwar\b/i, /\bstrikes?\b.{0,24}\b(?:iran|russia|israel|ukraine|yemen|houthi)\b/i, /\biran\b.{0,12}\bstrikes?\b/i, /\bmilitary\b/i, /\bsanctions?\b/i, /\battack\w*\b/i, /\bmissile\w*\b/i, /\bconflict\b/i],
    why: 'Conflict bids energy and defence, and drives capital into safe havens.',
    instruments: [['CL=F', 1], ['NG=F', 1], ['GC=F', 1], ['^VIX', 1], ['DX-Y.NYB', 1], ['^GSPC', -1]],
    sectors: [['Defense', 1], ['Energy', 1], ['Cons. Disc.', -1]],
  },
  {
    id: 'oil-up', theme: 'ENERGY', weight: 2,
    match: [/oil (?:rose|rises|jumps?|surges?|climbs?|rallies)/i, /\bopec\b.{0,30}\bcut\w*/i, /\bsupply (?:cut|disruption|outage)\w*/i, /crude.{0,16}(?:higher|rises?|jumps?)/i],
    why: 'Dearer energy is an input-cost tax on most of the economy and feeds straight back into inflation.',
    instruments: [['CL=F', 1], ['^TNX', 1], ['^GSPC', -1]],
    sectors: [['Energy', 1], ['Cons. Disc.', -1], ['Retail', -1], ['EV / Auto', 1]],
    sectorWhy: 'Expensive petrol is one of the few reliable tailwinds for electric vehicle demand.',
  },
  {
    id: 'oil-down', theme: 'ENERGY', weight: 2,
    match: [/oil (?:fell|falls|slid|slides|drops?|tumbles?)/i, /\bopec\b.{0,30}\b(?:raise|boost|increase)\w*/i, /crude.{0,16}(?:lower|falls?|drops?)/i, /\boversupply\b/i],
    why: 'Cheaper energy acts like a consumer tax cut and takes pressure off inflation.',
    instruments: [['CL=F', -1], ['^TNX', -1], ['^GSPC', 1]],
    sectors: [['Energy', -1], ['Cons. Disc.', 1], ['Retail', 1]],
  },
  {
    id: 'tariffs', theme: 'TRADE', weight: 3,
    match: [/\btariffs?\b/i, /\btrade war\b/i, /\bimport (?:duty|duties|levy|levies)\b/i, /\btrade restrictions?\b/i, /\bexport controls?\b/i],
    why: 'Tariffs raise input costs for importers and invite retaliation against exporters; they are inflationary and margin-negative.',
    instruments: [['^VIX', 1], ['GC=F', 1], ['^GSPC', -1], ['^NDX', -1], ['AUDUSD=X', -1]],
    sectors: [['Retail', -1], ['E-Commerce', -1], ['EV / Auto', -1], ['Technology', -1], ['Defense', 1]],
    sectorWhy: 'Retail, e-commerce and autos import the most physical goods, so a duty lands directly on their cost of sales.',
  },
  {
    id: 'credit-stress', theme: 'CREDIT', weight: 3,
    match: [/\bdefault\w*\b/i, /\bbankrupt\w*\b/i, /\bdebt crisis\b/i, /\bcredit (?:stress|crunch|risk)\b/i, /\bdowngrade[sd]?\b/i, /\bbailout\b/i, /\bbond (?:rout|selloff)\b/i],
    why: 'Credit stress is where trouble appears before it reaches share prices, and it hits lenders first.',
    instruments: [['^VIX', 1], ['GC=F', 1], ['^GSPC', -1], ['DX-Y.NYB', 1]],
    sectors: [['Financials', -1], ['Fintech', -1], ['Cons. Staples', 1]],
  },
  {
    id: 'qe-stimulus', theme: 'CREDIT', weight: 2,
    match: [/\bstimulus\b/i, /\bquantitative easing\b/i, /\bqe\b/, /\bliquidity injection\b/i, /\bbond buying\b/i],
    why: 'More liquidity has to go somewhere, and it reliably ends up in risk assets.',
    instruments: [['^GSPC', 1], ['^NDX', 1], ['BTC-USD', 1], ['GC=F', 1], ['DX-Y.NYB', -1]],
    sectors: [['Software', 1], ['AI / Data', 1], ['Fintech', 1]],
  },
  {
    id: 'crypto-move', theme: 'CRYPTO', weight: 2, follow: true,
    match: [/\bbitcoin\b/i, /\bethereum\b/i, /\bcrypto\b/i, /\bstablecoin\b/i, /\bspot etf\b/i, /\bdigital assets?\b/i],
    why: 'Crypto trades as the highest-beta expression of risk appetite and of expected liquidity.',
    instruments: [['BTC-USD', 1]],
    sectors: [['Fintech', 1]],
  },
  {
    id: 'ai-capex', theme: 'AI', weight: 2, follow: true,
    match: [/\bai\b.{0,30}\b(?:capex|spending|investment|data cent\w+|buildout)\b/i, /\bchips?\b.{0,24}\b(?:demand|export|ban|restriction)\w*/i, /\bsemiconductors?\b/i, /\bnvidia\b/i, /\bdata cent\w+\b/i],
    why: 'AI capital spending is the largest single earnings driver in the index right now, which makes it the largest concentration risk.',
    instruments: [['^NDX', 1], ['^GSPC', 1]],
    sectors: [['AI / Data', 1], ['Technology', 1], ['Software', 1]],
  },
  {
    id: 'earnings-beat', theme: 'EARNINGS', weight: 1,
    match: [/\bbeats? (?:estimates?|expectations?|forecasts?)\b/i, /\braises? (?:guidance|outlook|forecast)\b/i, /\bprofit (?:jump\w*|surge\w*|rose|rises)/i, /\brecord (?:revenue|profit|earnings)\b/i],
    why: 'Beats and raised guidance re-rate a sector, not only the company that reported.',
    instruments: [['^GSPC', 1]],
    sectors: [],
  },
  {
    id: 'earnings-miss', theme: 'EARNINGS', weight: 1,
    match: [/\bmisses? (?:estimates?|expectations?|forecasts?)\b/i, /\bcuts? (?:guidance|outlook|forecast)\b/i, /\bprofit (?:warning|fell|falls|slump\w*)/i, /\bwrites? down\b/i],
    why: 'A guidance cut usually reveals something about end demand across the sector.',
    instruments: [['^GSPC', -1]],
    sectors: [],
  },
  {
    id: 'gold-move', theme: 'ENERGY', weight: 2, follow: true,
    match: [/\bgold (?:rose|rises|falls|fell|slips?|climbs?|jumps?|slides?|steadies|hits?)\b/i, /\bbullion\b/i, /\bprecious metals?\b/i, /\bsilver (?:rose|rises|falls|fell|jumps?)\b/i],
    why: 'Gold is the clearest single read on real yields and on how much faith capital has in paper money.',
    instruments: [['GC=F', 1], ['SI=F', 1]],
    sectors: [],
  },
  {
    id: 'policy-outlook', theme: 'RATES', weight: 2,
    match: [/\bmonetary policy\b/i, /\bfed(?:eral reserve)?\b.{0,30}\b(?:outlook|decision|meeting|minutes|officials?|chair)\b/i, /\bfomc\b/i, /\bpolicy (?:path|outlook|meeting)\b/i, /\bcentral bank\b/i, /\becb\b/i, /\bbank of (?:england|japan)\b/i, /\bboj\b/i],
    why: 'Policy expectations, not the current rate, are what the whole curve and the dollar actually trade on.',
    instruments: [['^TNX', 0], ['DX-Y.NYB', 0]],
    sectors: [],
  },
  {
    id: 'global-equities', theme: 'EARNINGS', weight: 1, follow: true,
    match: [/\bnikkei\b/i, /\bhang seng\b/i, /\bftse\b/i, /\bdax\b/i, /\bcac\b/i, /\bstoxx\b/i, /\bshanghai composite\b/i, /\bs&p 500\b/i, /\bnasdaq\b/i, /\bdow\b/i, /\bstock (?:funds?|markets?)\b.{0,20}\b(?:up|rose|rises|gain)\w*/i],
    why: 'Overseas indices lead the US open; the overnight session is where the tone is usually set.',
    instruments: [['^GSPC', 1], ['^NDX', 1]],
    sectors: [],
  },
  {
    id: 'valuation', theme: 'EARNINGS', weight: 2,
    match: [/\b(?:over|too) ?(?:valued|expensive)\b/i, /\bstretched valuations?\b/i, /\bbubble\b/i, /\bfroth\w*\b/i, /\bcorrection\b/i, /\bovervalued\b/i],
    why: 'Valuation warnings do not time anything, but they mark where positioning is crowded.',
    instruments: [['^GSPC', -1], ['^NDX', -1], ['^VIX', 1]],
    sectors: [['Software', -1], ['AI / Data', -1]],
  },
  {
    id: 'banks', theme: 'CREDIT', weight: 2,
    match: [/\bbanks?\b.{0,30}\b(?:ceo|earnings|capital|deposits?|lending|stress|regulat\w+)\b/i, /\bbank of america\b/i, /\bjpmorgan\b/i, /\bgoldman\b/i, /\bregional banks?\b/i, /\blending standards?\b/i],
    why: 'Banks are the transmission mechanism for policy: what happens to them shows up in everything they lend to.',
    instruments: [],
    sectors: [['Financials', 0], ['Fintech', 0]],
  },
  {
    id: 'fx-cross', theme: 'DOLLAR', weight: 2,
    match: [/\b(?:euro|yen|sterling|pound|aussie|loonie|franc)\b.{0,40}\b(?:rose|rises|fell|falls|slid|slides|recovery|rally|weak\w*|strong\w*|bet)\b/i, /\beur\/usd\b/i, /\busd\/jpy\b/i, /\bgbp\/usd\b/i, /\bcarry trade\b/i],
    why: 'Currency moves are the cleanest signal of where capital is actually being allocated between economies.',
    instruments: [['DX-Y.NYB', 0], ['EURUSD=X', 0], ['USDJPY=X', 0]],
    sectors: [],
  },
  {
    id: 'energy-policy', theme: 'ENERGY', weight: 2,
    match: [/\benergy (?:projects?|policy|bill|law|permits?)\b/i, /\bpipelines?\b/i, /\bdrilling\b/i, /\blng\b/i, /\brefiner\w+\b/i, /\bnuclear\b/i, /\bgrid\b/i, /\bpower demand\b/i],
    why: 'Supply-side policy changes what energy costs for years, and data-centre demand has made power a tech input too.',
    instruments: [['CL=F', 0], ['NG=F', 0]],
    sectors: [['Energy', 1], ['AI / Data', 1]],
    sectorWhy: 'Cheaper or faster-permitted power is a direct input subsidy for data centres.',
  },
  {
    id: 'china', theme: 'CHINA', weight: 2, follow: true,
    match: [/\bchina\b/i, /\bbeijing\b/i, /\byuan\b/i, /\brenminbi\b/i, /\bpboc\b/i],
    why: 'China sets the marginal bid for industrial commodities, which is why the Australian dollar trades as a proxy for it.',
    instruments: [['AUDUSD=X', 1], ['CL=F', 1]],
    sectors: [['EV / Auto', 1], ['Technology', 1]],
  },
];

// Which stocks sit in each sector, so a sector-level read names actual tickers.
export const SECTOR_STOCKS = {
  'AI / Data': ['PLTR', 'AI'],
  'Apps': ['DUOL', 'LYFT', 'UBER', 'ABNB', 'DASH'],
  'Comm. Svcs.': ['GOOGL', 'META', 'CMCSA'],
  'Cons. Disc.': ['AMZN', 'NKE', 'SBUX', 'LULU'],
  'Cons. Staples': ['KO', 'PEP'],
  'Defense': ['LMT', 'RTX', 'BA', 'NOC', 'GD'],
  'E-Commerce': ['SHOP', 'ETSY', 'EBAY', 'MELI', 'BABA', 'CHWY', 'W'],
  'EV / Auto': ['TSLA', 'RIVN', 'LCID', 'NIO', 'LI', 'XPEV', 'F', 'GM', 'CHPT'],
  'Energy': ['XOM', 'CVX', 'COP', 'OXY', 'SLB'],
  'Financials': ['JPM', 'BAC', 'GS', 'MS', 'WFC', 'BLK', 'SCHW', 'AXP', 'C', 'WFC'],
  'Fintech': ['PYPL', 'SQ', 'COIN', 'HOOD', 'SOFI', 'AFRM', 'V', 'MA', 'UPST'],
  'Gaming': ['RBLX', 'EA', 'TTWO', 'GME', 'U'],
  'Healthcare': ['UNH', 'JNJ', 'ISRG', 'VEEV', 'HIMS', 'MDT', 'ABT', 'TDOC'],
  'Retail': ['WMT', 'COST'],
  'Social Media': ['SNAP', 'PINS', 'RDDT'],
  'Software': ['CRM', 'ORCL', 'ADBE', 'NOW', 'INTU', 'PANW', 'CRWD', 'SNOW', 'MDB', 'DDOG', 'NET', 'WDAY', 'TEAM', 'FTNT', 'ZS', 'HUBS', 'GTLB', 'IBM', 'SAP'],
  'Streaming': ['NFLX', 'SPOT', 'DIS', 'WBD', 'PARA'],
  'Technology': ['AAPL', 'MSFT', 'NVDA', 'AMD', 'INTC', 'QCOM', 'AVGO', 'TXN', 'MU', 'AMAT', 'LRCX', 'MRVL', 'ARM', 'SMCI', 'ON', 'KLAC'],
  'Telecom': ['T', 'VZ', 'TMUS'],
};

// Sectors a rule can touch that hold no stocks in this universe simply list none.

// ─── ECONOMIC CALENDAR ───────────────────────────────────────
// Which currency each release belongs to, and what it moves.
export const CURRENCY_INSTRUMENTS = {
  USD: ['DX-Y.NYB', '^TNX', '^GSPC', '^NDX', 'GC=F'],
  EUR: ['EURUSD=X', 'DX-Y.NYB'],
  GBP: ['GBPUSD=X'],
  JPY: ['USDJPY=X'],
  AUD: ['AUDUSD=X'],
  NZD: ['AUDUSD=X'],
  CAD: ['CL=F'],
  CHF: [],
  CNY: ['AUDUSD=X', 'CL=F'],
};

// Event title to theme, so a release can be shown next to the news covering it.
// Checked in order; the first match wins.
export const EVENT_TYPES = [
  { theme: 'RATES', match: /\b(?:cash rate|official cash rate|overnight rate|federal funds rate|policy rate|bank rate|rate statement|rate decision|interest rate|monetary policy|press conference|speaks|testimony|fomc|minutes|policy statement)\b/i,
    what: 'A policy decision or the commentary around one. These move the currency more than any data release.' },
  { theme: 'INFLATION', match: /\b(?:cpi|ppi|inflation|price index|pce|deflator)\b/i,
    what: 'An inflation print. It decides how soon the central bank can cut, which is what the whole curve trades on.' },
  { theme: 'JOBS', match: /\b(?:employment|payroll|unemployment|jobless|claims|job|labou?r)\b/i,
    what: 'A labour reading. Strong jobs let a central bank stay restrictive; weak jobs bring cuts forward.' },
  { theme: 'JOBS', match: /\b(?:gdp|growth|retail sales|consumer|confidence|sentiment|pmi|ism|manufacturing|services|industrial|production|durable)\b/i,
    what: 'An activity reading. It shapes the growth half of the central bank\'s mandate.' },
  { theme: 'ENERGY', match: /\b(?:oil|crude|inventories|gasoline|natural gas|opec)\b/i,
    what: 'An energy supply number. It feeds through to inflation and to margins.' },
  { theme: 'CREDIT', match: /\b(?:bond auction|debt|deficit|budget|treasury|borrowing)\b/i,
    what: 'A funding or fiscal number. Watch it for how much supply the bond market has to absorb.' },
  { theme: 'TRADE', match: /\b(?:trade balance|exports?|imports?|current account|tariff)\b/i,
    what: 'A trade number. It shows which way goods and the money paying for them are flowing.' },
];

export function classifyEvent(ev) {
  for (const t of EVENT_TYPES) {
    if (t.match.test(ev.title)) return { theme: t.theme, what: t.what };
  }
  return { theme: null, what: '' };
}

// Headlines plausibly about a given event: same currency region and same theme.
// Deliberately loose — this is "here is the coverage around it", not a claim
// that any article is about that specific release.
export function newsForEvent(ev, articles) {
  const { theme } = classifyEvent(ev);
  const cur = ev.country;
  const curWords = {
    USD: /\b(?:fed|federal reserve|fomc|powell|u\.?s\.?|america|dollar|treasury)\b/i,
    EUR: /\b(?:ecb|euro ?zone|euro|lagarde|germany|france|italy)\b/i,
    GBP: /\b(?:boe|bank of england|britain|uk|sterling|pound)\b/i,
    JPY: /\b(?:boj|bank of japan|japan|yen|nikkei)\b/i,
    AUD: /\b(?:rba|australia|aussie)\b/i,
    NZD: /\b(?:rbnz|new zealand|kiwi)\b/i,
    CAD: /\b(?:boc|bank of canada|canada|loonie)\b/i,
    CHF: /\b(?:snb|swiss|switzerland|franc)\b/i,
    CNY: /\b(?:china|beijing|pboc|yuan|renminbi)\b/i,
  }[cur];

  return articles.filter(a => {
    const themeHit = theme && a.hits?.some(h => h.theme === theme);
    const curHit = curWords && curWords.test(a.title + ' ' + (a.summary || ''));
    return themeHit && curHit;
  });
}

// ─── NOISE ───────────────────────────────────────────────────
// Financial outlets run large personal-finance desks: retirement columns,
// inheritance disputes, adviser Q&As, Buffett quizzes. It is real content and
// completely useless for reading capital flows, so it is dropped before
// classification rather than left to match a rule by accident.
export const NOISE = [
  /^opinion \|/i,
  /\bmy (?:wife|husband|sister|brother|mother|father|parents|son|daughter|adviser|advisor|portfolio|401|ira)\b/i,
  /\bi(?:'m| am| have| want| inherited)\b/i,
  /\bshould i\b/i,
  /\bhow (?:much|do|to) (?:i|you)\b/i,
  /\bretirement\b/i, /\bsocial security\b/i, /\bmedicare\b/i, /\bestate planning\b/i,
  /\bwealth management\b/i, /\bfinancial adviser|financial advisor\b/i,
  /\btake our quiz\b/i, /\bquiz\b/i,
  /\bdear (?:quentin|moneyist)\b/i, /\bmoneyist\b/i,
  /\bbest (?:credit cards?|savings accounts?|cd rates?|mortgage rates?)\b/i,
  /\bhoroscope\b/i, /\brecipe\b/i, /\bdating\b/i,
  /\bstudy shows\b/i, /\bultraprocessed\b/i,
  /\btips? (?:for|to)\b/i, /\bhere's how to\b/i, /\bwhat to know about your\b/i,
];

export function isNoise(title) {
  return NOISE.some(re => re.test(title));
}

// ─── SCORING ─────────────────────────────────────────────────

// Which rules a headline matches. Longer, more specific patterns are weighted
// higher via each rule's `weight`.
export function classify(title, summary = '') {
  const text = (title + ' ' + summary).replace(/\s+/g, ' ');
  const hits = [];
  for (const rule of RULES) {
    const matched = rule.match.filter(re => re.test(text));
    if (matched.length) hits.push({ rule, strength: matched.length });
  }
  return hits;
}

// ─── WHAT THE HEADLINE SAYS ──────────────────────────────────
// A rule knows what a kind of news usually does. The headline may say outright
// what happened ("bitcoin slides"), and then the headline wins.
const ROSE = String.raw`up|ris(?:e|es|en|ing)|rose|gain(?:s|ed|ing)?|climb(?:s|ed|ing)?|jump(?:s|ed|ing)?|surg(?:e|es|ed|ing)|rall(?:y|ies|ied|ying)|soar(?:s|ed|ing)?|rebound(?:s|ed|ing)?|bounc(?:e|es|ed|ing)|advanc(?:e|es|ed|ing)|recover(?:s|ed|ing|y)?|comeback|higher|record highs?|all-time highs?|best|strong(?:er|est)?|strengthen(?:s|ed)?|lift(?:s|ed)?|boost(?:s|ed)?`;
const FELL = String.raw`down|fall(?:s|en|ing)?|fell|drop(?:s|ped|ping)?|slid(?:e|es|ing)?|slip(?:s|ped|ping)?|sink(?:s|ing)?|sank|plung(?:e|es|ed|ing)|tumbl(?:e|es|ed|ing)|slump(?:s|ed|ing)?|declin(?:e|es|ed|ing)|retreat(?:s|ed|ing)?|eas(?:e|es|ed|ing)|crash(?:es|ed|ing)?|loss(?:es)?|los(?:e|es|ing)|lost|lower|record lows?|worst|weak(?:er|est|ens|ened|ness)?|sell-?off|selloff|rout|flunk(?:s|ed)?`;
const MOVE = new RegExp(`\\b(?:(${ROSE})|(${FELL}))\\b`, 'gi');
const NAMED = {
  'BTC-USD': /\b(?:bitcoin|btc)\b/i,
  'GC=F': /\b(?:gold|bullion)\b/i,
  'SI=F': /\bsilver\b/i,
  'CL=F': /\b(?:oil|crude|brent|wti)\b/i,
  'NG=F': /\b(?:natural|europe(?:an)?) gas\b/i,
  '^GSPC': /(?<!(?:asian?|europe(?:an)?|china|chinese|japan(?:ese)?|emerging|bank|chip|energy|tech) )\b(?:stocks|equities|wall street)\b|\bs&p 500\b(?! (?:stock|performer|compan|member))/i,
  '^NDX': /(?<!(?:asian?|europe(?:an)?|china|chinese|japan(?:ese)?|emerging|bank|energy) )\b(?:stocks|equities|wall street)\b|\bnasdaq\b(?! (?:stock|performer|compan|member))/i,
  '^TNX': /\b(?:treasury|bond|10-year(?: treasury)?) yields?\b/i,
  'DX-Y.NYB': /(?<!(?:australian|canadian|zealand|hong kong|singapore) )\bdollar\b/i,
  'EURUSD=X': /\beuro\b/i,
  'GBPUSD=X': /\b(?:sterling|british pound)\b/i,
  'AUDUSD=X': /\b(?:aussie|australian) dollar\b/i,
};
const plain = t => t
  .replace(/\b(?:pares?|pared|trims?|trimmed|erases?|erased|gives? up|gave up)\b.{0,16}\b(?:gains?|rally)\b.*/i, 'falls')
  .replace(/\b(?:pares?|pared|trims?|trimmed|erases?|erased)\b.{0,16}\b(?:loss(?:es)?|declines?|drop)\b.*/i, 'rises')
  .replace(/\b(?:from|off|below)\b(?: \S+){0,2} (?:highs?|peaks?|lows?)\b/gi, '');

/** What the headline itself says each market did: { 'BTC-USD': -1 } for "bitcoin slides". */
export function saidOf(title) {
  const out = {};
  for (const part of String(title).split(/[,;:?!]|\.\s|\s(?:as|while|after|amid|but|despite|following|when|before)\s/i)) {
    const t = plain(part); if (/\b(?:not|fails?|failed|never|unlikely)\b/i.test(t)) continue;
    for (const [sym, re] of Object.entries(NAMED)) {
      const m = re.exec(t); if (!m || sym in out) continue;
      // The first move after the name, or one right before it ("weaker dollar")
      const end = m.index + m[0].length, all = [...t.matchAll(MOVE)];
      const hit = all.find(x => x.index >= end) || all.findLast(x => x.index < m.index && /^(?:\s\S+)?\s$/.test(t.slice(x.index + x[0].length, m.index)));
      if (hit) out[sym] = hit[1] ? 1 : -1;
    }
  }
  return out;
}

const GOOD = new RegExp(`\\b(?:${ROSE}|deals?|stimulus|approv\\w+|expands?|growth|beats?|optimism)\\b`, 'i');
const BAD = new RegExp(`\\b(?:${FELL}|curbs?|restrict\\w*|bans?|block(?:s|ed)?|sanctions?|tensions?|crackdown|tariffs?|contracts|shrinks?|slowdown|scandal|probe|hack|crisis|uncertainty|tumultuous|takes down)\\b`, 'i');
/** Good or bad news on the whole. 0 when the headline says both, or neither. */
export function toneOf(title) { const t = plain(title); return GOOD.test(t) - BAD.test(t); }

/** The markets one story points at, with the ones its headline names first. */
export function pointsTo(title, rules) {
  const said = saidOf(title), tone = toneOf(title), sum = {};
  for (const rule of rules) for (const [sym, dir] of rule.instruments) sum[sym] = (sum[sym] || 0) + (rule.follow ? dir * tone : dir);
  const rest = Object.entries(sum).filter(([sym, v]) => !(sym in said) && v).map(([sym, v]) => [sym, Math.sign(v)]);
  return [...Object.entries(said), ...rest];
}

// Net direction per instrument and per sector across a set of articles.
//
// Returns scores normalised to -1..1 plus the article count behind each, so a
// read backed by one loose keyword match cannot look like a trend.
export function aggregateImpact(articles) {
  const inst = {}, sect = {}, themes = {};

  for (const a of articles) {
    const said = saidOf(a.title || ''), tone = toneOf(a.title || '');
    for (const { rule, strength } of a.hits || []) {
      const w = rule.weight * strength;
      themes[rule.theme] = (themes[rule.theme] || 0) + w;

      for (const [sym, usual] of rule.instruments) {
        const dir = said[sym] ?? (rule.follow ? usual * tone : usual);
        inst[sym] = inst[sym] || { score: 0, weight: 0, articles: new Set(), reasons: new Map() };
        inst[sym].score += dir * w;
        inst[sym].weight += w;
        inst[sym].articles.add(a.id);
        const why = inst[sym].reasons.get(rule.id) || { dir: 0, why: rule.why, theme: rule.theme }; why.dir += dir; inst[sym].reasons.set(rule.id, why);
      }
      for (const [s, usual] of rule.sectors) {
        const dir = rule.follow ? usual * tone : usual;
        sect[s] = sect[s] || { score: 0, weight: 0, articles: new Set(), reasons: new Map() };
        sect[s].score += dir * w;
        sect[s].weight += w;
        sect[s].articles.add(a.id);
        const why = sect[s].reasons.get(rule.id) || { dir: 0, why: rule.sectorWhy || rule.why, theme: rule.theme };
        why.dir += dir; sect[s].reasons.set(rule.id, why);
      }
    }
  }

  const finish = obj => Object.entries(obj).map(([k, v]) => ({
    key: k,
    bias: v.weight ? v.score / v.weight : 0,   // -1..1
    weight: v.weight,
    articles: v.articles.size,
    reasons: [...v.reasons.values()].map(x => ({ ...x, dir: Math.sign(x.dir) })),
  })).sort((a, b) => Math.abs(b.bias) * b.weight - Math.abs(a.bias) * a.weight);

  return {
    instruments: finish(inst),
    sectors: finish(sect),
    themes: Object.entries(themes).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ theme: k, weight: v })),
  };
}

export function biasLabel(bias, articles) {
  if (articles < 2 || Math.abs(bias) < 0.2) return { word: 'Mixed', dir: 0 };
  if (bias >= 0.6) return { word: 'Helped', dir: 1 };
  if (bias > 0) return { word: 'Slightly helped', dir: 1 };
  if (bias <= -0.6) return { word: 'Hurt', dir: -1 };
  return { word: 'Slightly hurt', dir: -1 };
}

// ─── WHERE THE MONEY ACTUALLY IS ─────────────────────────────
// This one is not news-derived. It reads live prices, so it reports what
// capital is doing rather than what it is being told to do.
//
// quotes: { 'DX-Y.NYB': {changePct}, '^VIX': {...}, ... }
export function moneyFlow(quotes) {
  const g = sym => quotes?.[sym]?.changePct;
  const dxy = g('DX-Y.NYB'), vix = g('^VIX'), tnx = g('^TNX');
  const spx = g('^GSPC'), gold = g('GC=F'), btc = g('BTC-USD');

  const signals = [];
  let score = 0, counted = 0;

  const add = (cond, pts, text) => {
    if (cond == null) return;
    score += pts; counted++;
    signals.push({ text, dir: pts > 0 ? 1 : pts < 0 ? -1 : 0 });
  };

  if (vix != null) add(vix, vix > 3 ? -2 : vix < -3 ? 2 : 0,
    vix > 3 ? 'VIX up ' + vix.toFixed(1) + '%, money is paying up for protection'
    : vix < -3 ? 'VIX down ' + Math.abs(vix).toFixed(1) + '%, hedges being sold, fear draining'
    : 'VIX flat, no urgency either way');

  if (dxy != null) add(dxy, dxy > 0.3 ? -1 : dxy < -0.3 ? 1 : 0,
    dxy > 0.3 ? 'Dollar up ' + dxy.toFixed(2) + '%, capital moving into cash and the US'
    : dxy < -0.3 ? 'Dollar down ' + Math.abs(dxy).toFixed(2) + '%, money leaving the dollar for risk'
    : 'Dollar flat, no clear rotation');

  if (gold != null) add(gold, gold > 1 ? -1 : gold < -1 ? 1 : 0,
    gold > 1 ? 'Gold up ' + gold.toFixed(2) + '%, demand for a store of value'
    : gold < -1 ? 'Gold down ' + Math.abs(gold).toFixed(2) + '%, no bid for safety'
    : 'Gold flat');

  if (spx != null) add(spx, spx > 0.4 ? 2 : spx < -0.4 ? -2 : 0,
    spx > 0.4 ? 'S&P up ' + spx.toFixed(2) + '%, money is being put to work'
    : spx < -0.4 ? 'S&P down ' + Math.abs(spx).toFixed(2) + '%, equities being sold'
    : 'S&P flat');

  if (btc != null) add(btc, btc > 2 ? 1 : btc < -2 ? -1 : 0,
    btc > 2 ? 'Bitcoin up ' + btc.toFixed(1) + '%, the speculative end is bid'
    : btc < -2 ? 'Bitcoin down ' + Math.abs(btc).toFixed(1) + '%, risk appetite shrinking'
    : 'Bitcoin flat');

  if (tnx != null) signals.push({
    text: 'US 10-year yield ' + (tnx >= 0 ? 'up ' : 'down ') + Math.abs(tnx).toFixed(2) +
      '%, ' + (tnx >= 0 ? 'bonds being sold, so money is not hiding there' : 'bonds being bought, the classic defensive move'),
    dir: 0,
  });

  const norm = counted ? score / (counted * 2) : 0;
  const regime =
    norm >= 0.4  ? { word: 'Into risk',       note: 'Money is moving out of safety and into risk.' } :
    norm >= 0.15 ? { word: 'Slightly into risk',  note: 'Mild appetite for risk, nothing decisive.' } :
    norm <= -0.4 ? { word: 'Into safety',      note: 'Capital is moving to safety: cash, bonds, gold.' } :
    norm <= -0.15? { word: 'Slightly into safety', note: 'Defensive tilt, but not a scramble.' } :
                   { word: 'No clear flow', note: 'Cross-currents. No side has control today.' };

  return { regime, score: norm, signals };
}
