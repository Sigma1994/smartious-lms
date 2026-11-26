/**
 * data/fees.js — fees by country, for the fee calculator
 * (components/FeeCalculator.jsx).
 *
 * A family's price list follows where the child lives (approved November
 * 2026, after the pricing review):
 *   kenya          Kenya shillings      about 20% below the 2027 dollar fee
 *   uganda         Uganda shillings     set against Kampala day-school fees
 *   tanzania       Tanzania shillings   at the Kenya level
 *   international  US dollars           the 2027 dollar fees
 *
 * Tuition is per student, per three-month term; a school year is three
 * terms. Paying monthly costs 5% more than paying termly. For a country on
 * the international list the calculator can also show an approximate
 * amount in the local currency, from the day's exchange rate (GET /api/fx);
 * the invoice is in US dollars.
 */
export const TERMS_PER_YEAR = 3
export const MONTHLY_SURCHARGE = 0.05
export const SIBLING_SECOND = 0.10          // two children: off the tuition of the child with the lower fee
export const SIBLING_FAMILY = 0.15          // three or more: off every child's tuition

// Termly tuition by level id. `step` is what a monthly amount is rounded to.
export const PRICE_LISTS = {
  international: {
    // The 2027 dollar fees. The approved 10% rise (1,395 / 1,775 /
    // 2,160 / 2,495; IB 1,535 / 1,955 / 2,375 / 2,745) goes in here together
    // with the site-wide wording, not before.
    currency: 'USD', step: 1, assessment: 45, board: 100,
    term: { primary: 1269, lower: 1614, middle: 1962, upper: 2307, pyp: 1395, myp1: 1776, myp4: 2157, dp: 2538 },
  },
  kenya: {
    currency: 'KES', step: 50, assessment: 5800, board: 13000,
    term: { primary: 132000, lower: 168000, middle: 204000, upper: 240000, pyp: 145000, myp1: 185000, myp4: 224000, dp: 264000,
      cbc_online: 64000, cbc_centre: 80000 },
  },
  uganda: {
    currency: 'UGX', step: 1000, assessment: 165000, board: 370000,
    term: { primary: 2900000, lower: 3600000, middle: 4400000, upper: 5200000, pyp: 3200000, myp1: 3950000, myp4: 4850000, dp: 5700000 },
  },
  tanzania: {
    currency: 'TZS', step: 1000, assessment: 120000, board: 265000,
    term: { primary: 2700000, lower: 3400000, middle: 4150000, upper: 4900000, pyp: 2950000, myp1: 3750000, myp4: 4550000, dp: 5400000 },
  },
}

// Where the child lives → price list, and the currency to show.
// `tz` are browser time zones used for the first guess; the parent can change it.
// Every country, in alphabetical order. Kenya, Uganda and Tanzania have their
// own lists; every other country is on the dollar list, shown with its own
// currency where the day's rates include it.
export const COUNTRIES = [
  { id: 'af', name: "Afghanistan", list: 'international', show: 'AFN', tz: ['Asia/Kabul'] },
  { id: 'al', name: "Albania", list: 'international', show: 'ALL', tz: ['Europe/Tirane'] },
  { id: 'dz', name: "Algeria", list: 'international', show: 'DZD', tz: ['Africa/Algiers'] },
  { id: 'ad', name: "Andorra", list: 'international', show: 'EUR', tz: ['Europe/Andorra'] },
  { id: 'ao', name: "Angola", list: 'international', show: 'AOA', tz: ['Africa/Luanda'] },
  { id: 'ag', name: "Antigua and Barbuda", list: 'international', show: 'XCD', tz: ['America/Antigua'] },
  { id: 'ar', name: "Argentina", list: 'international', show: 'ARS', tz: ['America/Argentina/Buenos_Aires', 'America/Buenos_Aires'] },
  { id: 'am', name: "Armenia", list: 'international', show: 'AMD', tz: ['Asia/Yerevan'] },
  { id: 'au', name: "Australia", list: 'international', show: 'AUD', tz: ['Australia/Sydney', 'Australia/Melbourne', 'Australia/Brisbane', 'Australia/Perth', 'Australia/Adelaide', 'Australia/Hobart', 'Australia/Darwin'] },
  { id: 'at', name: "Austria", list: 'international', show: 'EUR', tz: ['Europe/Vienna'] },
  { id: 'az', name: "Azerbaijan", list: 'international', show: 'AZN', tz: ['Asia/Baku'] },
  { id: 'bs', name: "Bahamas", list: 'international', show: 'BSD', tz: ['America/Nassau'] },
  { id: 'bh', name: "Bahrain", list: 'international', show: 'BHD', tz: ['Asia/Bahrain'] },
  { id: 'bd', name: "Bangladesh", list: 'international', show: 'BDT', tz: ['Asia/Dhaka'] },
  { id: 'bb', name: "Barbados", list: 'international', show: 'BBD', tz: ['America/Barbados'] },
  { id: 'by', name: "Belarus", list: 'international', show: 'BYN', tz: ['Europe/Minsk'] },
  { id: 'be', name: "Belgium", list: 'international', show: 'EUR', tz: ['Europe/Brussels'] },
  { id: 'bz', name: "Belize", list: 'international', show: 'BZD', tz: ['America/Belize'] },
  { id: 'bj', name: "Benin", list: 'international', show: 'XOF', tz: ['Africa/Porto-Novo'] },
  { id: 'bt', name: "Bhutan", list: 'international', show: 'BTN', tz: ['Asia/Thimphu'] },
  { id: 'bo', name: "Bolivia", list: 'international', show: 'BOB', tz: ['America/La_Paz'] },
  { id: 'ba', name: "Bosnia and Herzegovina", list: 'international', show: 'BAM', tz: ['Europe/Sarajevo'] },
  { id: 'bw', name: "Botswana", list: 'international', show: 'BWP', tz: ['Africa/Gaborone'] },
  { id: 'br', name: "Brazil", list: 'international', show: 'BRL', tz: ['America/Sao_Paulo', 'America/Bahia', 'America/Fortaleza', 'America/Recife', 'America/Manaus', 'America/Belem'] },
  { id: 'bn', name: "Brunei", list: 'international', show: 'BND', tz: ['Asia/Brunei'] },
  { id: 'bg', name: "Bulgaria", list: 'international', show: 'BGN', tz: ['Europe/Sofia'] },
  { id: 'bf', name: "Burkina Faso", list: 'international', show: 'XOF', tz: ['Africa/Ouagadougou'] },
  { id: 'bi', name: "Burundi", list: 'international', show: 'BIF', tz: ['Africa/Bujumbura'] },
  { id: 'cv', name: "Cabo Verde", list: 'international', show: 'CVE', tz: ['Atlantic/Cape_Verde'] },
  { id: 'kh', name: "Cambodia", list: 'international', show: 'KHR', tz: ['Asia/Phnom_Penh'] },
  { id: 'cm', name: "Cameroon", list: 'international', show: 'XAF', tz: ['Africa/Douala'] },
  { id: 'ca', name: "Canada", list: 'international', show: 'CAD', tz: ['America/Toronto', 'America/Vancouver', 'America/Edmonton', 'America/Winnipeg', 'America/Halifax', 'America/Regina', 'America/St_Johns'] },
  { id: 'cf', name: "Central African Republic", list: 'international', show: 'XAF', tz: ['Africa/Bangui'] },
  { id: 'td', name: "Chad", list: 'international', show: 'XAF', tz: ['Africa/Ndjamena'] },
  { id: 'cl', name: "Chile", list: 'international', show: 'CLP', tz: ['America/Santiago'] },
  { id: 'cn', name: "China", list: 'international', show: 'CNY', tz: ['Asia/Shanghai'] },
  { id: 'co', name: "Colombia", list: 'international', show: 'COP', tz: ['America/Bogota'] },
  { id: 'km', name: "Comoros", list: 'international', show: 'KMF', tz: ['Indian/Comoro'] },
  { id: 'cg', name: "Congo (Brazzaville)", list: 'international', show: 'XAF', tz: ['Africa/Brazzaville'] },
  { id: 'cd', name: "Congo (DR)", list: 'international', show: 'CDF', tz: ['Africa/Kinshasa', 'Africa/Lubumbashi'] },
  { id: 'cr', name: "Costa Rica", list: 'international', show: 'CRC', tz: ['America/Costa_Rica'] },
  { id: 'ci', name: "Cote d'Ivoire", list: 'international', show: 'XOF', tz: ['Africa/Abidjan'] },
  { id: 'hr', name: "Croatia", list: 'international', show: 'EUR', tz: ['Europe/Zagreb'] },
  { id: 'cu', name: "Cuba", list: 'international', show: 'CUP', tz: ['America/Havana'] },
  { id: 'cy', name: "Cyprus", list: 'international', show: 'EUR', tz: ['Asia/Nicosia'] },
  { id: 'cz', name: "Czechia", list: 'international', show: 'CZK', tz: ['Europe/Prague'] },
  { id: 'dk', name: "Denmark", list: 'international', show: 'DKK', tz: ['Europe/Copenhagen'] },
  { id: 'dj', name: "Djibouti", list: 'international', show: 'DJF', tz: ['Africa/Djibouti'] },
  { id: 'dm', name: "Dominica", list: 'international', show: 'XCD', tz: ['America/Dominica'] },
  { id: 'do', name: "Dominican Republic", list: 'international', show: 'DOP', tz: ['America/Santo_Domingo'] },
  { id: 'ec', name: "Ecuador", list: 'international', show: 'USD', tz: ['America/Guayaquil'] },
  { id: 'eg', name: "Egypt", list: 'international', show: 'EGP', tz: ['Africa/Cairo'] },
  { id: 'sv', name: "El Salvador", list: 'international', show: 'USD', tz: ['America/El_Salvador'] },
  { id: 'gq', name: "Equatorial Guinea", list: 'international', show: 'XAF', tz: ['Africa/Malabo'] },
  { id: 'er', name: "Eritrea", list: 'international', show: 'ERN', tz: ['Africa/Asmara'] },
  { id: 'ee', name: "Estonia", list: 'international', show: 'EUR', tz: ['Europe/Tallinn'] },
  { id: 'sz', name: "Eswatini", list: 'international', show: 'SZL', tz: ['Africa/Mbabane'] },
  { id: 'et', name: "Ethiopia", list: 'international', show: 'ETB', tz: ['Africa/Addis_Ababa'] },
  { id: 'fj', name: "Fiji", list: 'international', show: 'FJD', tz: ['Pacific/Fiji'] },
  { id: 'fi', name: "Finland", list: 'international', show: 'EUR', tz: ['Europe/Helsinki'] },
  { id: 'fr', name: "France", list: 'international', show: 'EUR', tz: ['Europe/Paris'] },
  { id: 'ga', name: "Gabon", list: 'international', show: 'XAF', tz: ['Africa/Libreville'] },
  { id: 'gm', name: "Gambia", list: 'international', show: 'GMD', tz: ['Africa/Banjul'] },
  { id: 'ge', name: "Georgia", list: 'international', show: 'GEL', tz: ['Asia/Tbilisi'] },
  { id: 'de', name: "Germany", list: 'international', show: 'EUR', tz: ['Europe/Berlin'] },
  { id: 'gh', name: "Ghana", list: 'international', show: 'GHS', tz: ['Africa/Accra'] },
  { id: 'gr', name: "Greece", list: 'international', show: 'EUR', tz: ['Europe/Athens'] },
  { id: 'gd', name: "Grenada", list: 'international', show: 'XCD', tz: ['America/Grenada'] },
  { id: 'gt', name: "Guatemala", list: 'international', show: 'GTQ', tz: ['America/Guatemala'] },
  { id: 'gn', name: "Guinea", list: 'international', show: 'GNF', tz: ['Africa/Conakry'] },
  { id: 'gw', name: "Guinea-Bissau", list: 'international', show: 'XOF', tz: ['Africa/Bissau'] },
  { id: 'gy', name: "Guyana", list: 'international', show: 'GYD', tz: ['America/Guyana'] },
  { id: 'ht', name: "Haiti", list: 'international', show: 'HTG', tz: ['America/Port-au-Prince'] },
  { id: 'hn', name: "Honduras", list: 'international', show: 'HNL', tz: ['America/Tegucigalpa'] },
  { id: 'hk', name: "Hong Kong", list: 'international', show: 'HKD', tz: ['Asia/Hong_Kong'] },
  { id: 'hu', name: "Hungary", list: 'international', show: 'HUF', tz: ['Europe/Budapest'] },
  { id: 'is', name: "Iceland", list: 'international', show: 'ISK', tz: ['Atlantic/Reykjavik'] },
  { id: 'in', name: "India", list: 'international', show: 'INR', tz: ['Asia/Kolkata', 'Asia/Calcutta'] },
  { id: 'id', name: "Indonesia", list: 'international', show: 'IDR', tz: ['Asia/Jakarta', 'Asia/Makassar', 'Asia/Jayapura'] },
  { id: 'ir', name: "Iran", list: 'international', show: 'IRR', tz: ['Asia/Tehran'] },
  { id: 'iq', name: "Iraq", list: 'international', show: 'IQD', tz: ['Asia/Baghdad'] },
  { id: 'ie', name: "Ireland", list: 'international', show: 'EUR', tz: ['Europe/Dublin'] },
  { id: 'il', name: "Israel", list: 'international', show: 'ILS', tz: ['Asia/Jerusalem'] },
  { id: 'it', name: "Italy", list: 'international', show: 'EUR', tz: ['Europe/Rome'] },
  { id: 'jm', name: "Jamaica", list: 'international', show: 'JMD', tz: ['America/Jamaica'] },
  { id: 'jp', name: "Japan", list: 'international', show: 'JPY', tz: ['Asia/Tokyo'] },
  { id: 'jo', name: "Jordan", list: 'international', show: 'JOD', tz: ['Asia/Amman'] },
  { id: 'kz', name: "Kazakhstan", list: 'international', show: 'KZT', tz: ['Asia/Almaty'] },
  { id: 'ke', name: "Kenya", list: 'kenya', show: 'KES', tz: ['Africa/Nairobi'] },
  { id: 'ki', name: "Kiribati", list: 'international', show: 'AUD', tz: ['Pacific/Tarawa'] },
  { id: 'xk', name: "Kosovo", list: 'international', show: 'EUR', tz: [] },
  { id: 'kw', name: "Kuwait", list: 'international', show: 'KWD', tz: ['Asia/Kuwait'] },
  { id: 'kg', name: "Kyrgyzstan", list: 'international', show: 'KGS', tz: ['Asia/Bishkek'] },
  { id: 'la', name: "Laos", list: 'international', show: 'LAK', tz: ['Asia/Vientiane'] },
  { id: 'lv', name: "Latvia", list: 'international', show: 'EUR', tz: ['Europe/Riga'] },
  { id: 'lb', name: "Lebanon", list: 'international', show: 'LBP', tz: ['Asia/Beirut'] },
  { id: 'ls', name: "Lesotho", list: 'international', show: 'LSL', tz: ['Africa/Maseru'] },
  { id: 'lr', name: "Liberia", list: 'international', show: 'LRD', tz: ['Africa/Monrovia'] },
  { id: 'ly', name: "Libya", list: 'international', show: 'LYD', tz: ['Africa/Tripoli'] },
  { id: 'li', name: "Liechtenstein", list: 'international', show: 'CHF', tz: ['Europe/Vaduz'] },
  { id: 'lt', name: "Lithuania", list: 'international', show: 'EUR', tz: ['Europe/Vilnius'] },
  { id: 'lu', name: "Luxembourg", list: 'international', show: 'EUR', tz: ['Europe/Luxembourg'] },
  { id: 'mo', name: "Macao", list: 'international', show: 'MOP', tz: ['Asia/Macau'] },
  { id: 'mg', name: "Madagascar", list: 'international', show: 'MGA', tz: ['Indian/Antananarivo'] },
  { id: 'mw', name: "Malawi", list: 'international', show: 'MWK', tz: ['Africa/Blantyre'] },
  { id: 'my', name: "Malaysia", list: 'international', show: 'MYR', tz: ['Asia/Kuala_Lumpur'] },
  { id: 'mv', name: "Maldives", list: 'international', show: 'MVR', tz: ['Indian/Maldives'] },
  { id: 'ml', name: "Mali", list: 'international', show: 'XOF', tz: ['Africa/Bamako'] },
  { id: 'mt', name: "Malta", list: 'international', show: 'EUR', tz: ['Europe/Malta'] },
  { id: 'mh', name: "Marshall Islands", list: 'international', show: 'USD', tz: ['Pacific/Majuro'] },
  { id: 'mr', name: "Mauritania", list: 'international', show: 'MRU', tz: ['Africa/Nouakchott'] },
  { id: 'mu', name: "Mauritius", list: 'international', show: 'MUR', tz: ['Indian/Mauritius'] },
  { id: 'mx', name: "Mexico", list: 'international', show: 'MXN', tz: ['America/Mexico_City', 'America/Monterrey', 'America/Cancun', 'America/Tijuana'] },
  { id: 'fm', name: "Micronesia", list: 'international', show: 'USD', tz: ['Pacific/Pohnpei'] },
  { id: 'md', name: "Moldova", list: 'international', show: 'MDL', tz: ['Europe/Chisinau'] },
  { id: 'mc', name: "Monaco", list: 'international', show: 'EUR', tz: ['Europe/Monaco'] },
  { id: 'mn', name: "Mongolia", list: 'international', show: 'MNT', tz: ['Asia/Ulaanbaatar'] },
  { id: 'me', name: "Montenegro", list: 'international', show: 'EUR', tz: ['Europe/Podgorica'] },
  { id: 'ma', name: "Morocco", list: 'international', show: 'MAD', tz: ['Africa/Casablanca'] },
  { id: 'mz', name: "Mozambique", list: 'international', show: 'MZN', tz: ['Africa/Maputo'] },
  { id: 'mm', name: "Myanmar", list: 'international', show: 'MMK', tz: ['Asia/Yangon'] },
  { id: 'na', name: "Namibia", list: 'international', show: 'NAD', tz: ['Africa/Windhoek'] },
  { id: 'nr', name: "Nauru", list: 'international', show: 'AUD', tz: ['Pacific/Nauru'] },
  { id: 'np', name: "Nepal", list: 'international', show: 'NPR', tz: ['Asia/Kathmandu'] },
  { id: 'nl', name: "Netherlands", list: 'international', show: 'EUR', tz: ['Europe/Amsterdam'] },
  { id: 'nz', name: "New Zealand", list: 'international', show: 'NZD', tz: ['Pacific/Auckland'] },
  { id: 'ni', name: "Nicaragua", list: 'international', show: 'NIO', tz: ['America/Managua'] },
  { id: 'ne', name: "Niger", list: 'international', show: 'XOF', tz: ['Africa/Niamey'] },
  { id: 'ng', name: "Nigeria", list: 'international', show: 'NGN', tz: ['Africa/Lagos'] },
  { id: 'kp', name: "North Korea", list: 'international', show: 'KPW', tz: ['Asia/Pyongyang'] },
  { id: 'mk', name: "North Macedonia", list: 'international', show: 'MKD', tz: ['Europe/Skopje'] },
  { id: 'no', name: "Norway", list: 'international', show: 'NOK', tz: ['Europe/Oslo'] },
  { id: 'om', name: "Oman", list: 'international', show: 'OMR', tz: ['Asia/Muscat'] },
  { id: 'pk', name: "Pakistan", list: 'international', show: 'PKR', tz: ['Asia/Karachi'] },
  { id: 'pw', name: "Palau", list: 'international', show: 'USD', tz: ['Pacific/Palau'] },
  { id: 'ps', name: "Palestine", list: 'international', show: 'ILS', tz: ['Asia/Gaza', 'Asia/Hebron'] },
  { id: 'pa', name: "Panama", list: 'international', show: 'USD', tz: ['America/Panama'] },
  { id: 'pg', name: "Papua New Guinea", list: 'international', show: 'PGK', tz: ['Pacific/Port_Moresby'] },
  { id: 'py', name: "Paraguay", list: 'international', show: 'PYG', tz: ['America/Asuncion'] },
  { id: 'pe', name: "Peru", list: 'international', show: 'PEN', tz: ['America/Lima'] },
  { id: 'ph', name: "Philippines", list: 'international', show: 'PHP', tz: ['Asia/Manila'] },
  { id: 'pl', name: "Poland", list: 'international', show: 'PLN', tz: ['Europe/Warsaw'] },
  { id: 'pt', name: "Portugal", list: 'international', show: 'EUR', tz: ['Europe/Lisbon'] },
  { id: 'pr', name: "Puerto Rico", list: 'international', show: 'USD', tz: ['America/Puerto_Rico'] },
  { id: 'qa', name: "Qatar", list: 'international', show: 'QAR', tz: ['Asia/Qatar'] },
  { id: 'ro', name: "Romania", list: 'international', show: 'RON', tz: ['Europe/Bucharest'] },
  { id: 'ru', name: "Russia", list: 'international', show: 'RUB', tz: ['Europe/Moscow'] },
  { id: 'rw', name: "Rwanda", list: 'international', show: 'RWF', tz: ['Africa/Kigali'] },
  { id: 'kn', name: "Saint Kitts and Nevis", list: 'international', show: 'XCD', tz: ['America/St_Kitts'] },
  { id: 'lc', name: "Saint Lucia", list: 'international', show: 'XCD', tz: ['America/St_Lucia'] },
  { id: 'vc', name: "Saint Vincent and the Grenadines", list: 'international', show: 'XCD', tz: ['America/St_Vincent'] },
  { id: 'ws', name: "Samoa", list: 'international', show: 'WST', tz: ['Pacific/Apia'] },
  { id: 'sm', name: "San Marino", list: 'international', show: 'EUR', tz: ['Europe/San_Marino'] },
  { id: 'st', name: "Sao Tome and Principe", list: 'international', show: 'STN', tz: ['Africa/Sao_Tome'] },
  { id: 'sa', name: "Saudi Arabia", list: 'international', show: 'SAR', tz: ['Asia/Riyadh'] },
  { id: 'sn', name: "Senegal", list: 'international', show: 'XOF', tz: ['Africa/Dakar'] },
  { id: 'rs', name: "Serbia", list: 'international', show: 'RSD', tz: ['Europe/Belgrade'] },
  { id: 'sc', name: "Seychelles", list: 'international', show: 'SCR', tz: ['Indian/Mahe'] },
  { id: 'sl', name: "Sierra Leone", list: 'international', show: 'SLE', tz: ['Africa/Freetown'] },
  { id: 'sg', name: "Singapore", list: 'international', show: 'SGD', tz: ['Asia/Singapore'] },
  { id: 'sk', name: "Slovakia", list: 'international', show: 'EUR', tz: ['Europe/Bratislava'] },
  { id: 'si', name: "Slovenia", list: 'international', show: 'EUR', tz: ['Europe/Ljubljana'] },
  { id: 'sb', name: "Solomon Islands", list: 'international', show: 'SBD', tz: ['Pacific/Guadalcanal'] },
  { id: 'so', name: "Somalia", list: 'international', show: 'USD', tz: ['Africa/Mogadishu'] },
  { id: 'za', name: "South Africa", list: 'international', show: 'ZAR', tz: ['Africa/Johannesburg'] },
  { id: 'kr', name: "South Korea", list: 'international', show: 'KRW', tz: ['Asia/Seoul'] },
  { id: 'ss', name: "South Sudan", list: 'international', show: 'USD', tz: ['Africa/Juba'] },
  { id: 'es', name: "Spain", list: 'international', show: 'EUR', tz: ['Europe/Madrid'] },
  { id: 'lk', name: "Sri Lanka", list: 'international', show: 'LKR', tz: ['Asia/Colombo'] },
  { id: 'sd', name: "Sudan", list: 'international', show: 'SDG', tz: ['Africa/Khartoum'] },
  { id: 'sr', name: "Suriname", list: 'international', show: 'SRD', tz: ['America/Paramaribo'] },
  { id: 'se', name: "Sweden", list: 'international', show: 'SEK', tz: ['Europe/Stockholm'] },
  { id: 'ch', name: "Switzerland", list: 'international', show: 'CHF', tz: ['Europe/Zurich'] },
  { id: 'sy', name: "Syria", list: 'international', show: 'SYP', tz: ['Asia/Damascus'] },
  { id: 'tw', name: "Taiwan", list: 'international', show: 'TWD', tz: ['Asia/Taipei'] },
  { id: 'tj', name: "Tajikistan", list: 'international', show: 'TJS', tz: ['Asia/Dushanbe'] },
  { id: 'tz', name: "Tanzania", list: 'tanzania', show: 'TZS', tz: ['Africa/Dar_es_Salaam'] },
  { id: 'th', name: "Thailand", list: 'international', show: 'THB', tz: ['Asia/Bangkok'] },
  { id: 'tl', name: "Timor-Leste", list: 'international', show: 'USD', tz: ['Asia/Dili'] },
  { id: 'tg', name: "Togo", list: 'international', show: 'XOF', tz: ['Africa/Lome'] },
  { id: 'to', name: "Tonga", list: 'international', show: 'TOP', tz: ['Pacific/Tongatapu'] },
  { id: 'tt', name: "Trinidad and Tobago", list: 'international', show: 'TTD', tz: ['America/Port_of_Spain'] },
  { id: 'tn', name: "Tunisia", list: 'international', show: 'TND', tz: ['Africa/Tunis'] },
  { id: 'tr', name: "Turkey", list: 'international', show: 'TRY', tz: ['Europe/Istanbul'] },
  { id: 'tm', name: "Turkmenistan", list: 'international', show: 'TMT', tz: ['Asia/Ashgabat'] },
  { id: 'tv', name: "Tuvalu", list: 'international', show: 'AUD', tz: ['Pacific/Funafuti'] },
  { id: 'ug', name: "Uganda", list: 'uganda', show: 'UGX', tz: ['Africa/Kampala'] },
  { id: 'ua', name: "Ukraine", list: 'international', show: 'UAH', tz: ['Europe/Kyiv', 'Europe/Kiev'] },
  { id: 'ae', name: "United Arab Emirates", list: 'international', show: 'AED', tz: ['Asia/Dubai'] },
  { id: 'gb', name: "United Kingdom", list: 'international', show: 'GBP', tz: ['Europe/London'] },
  { id: 'us', name: "United States", list: 'international', show: 'USD', tz: ['America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles', 'America/Phoenix', 'America/Anchorage', 'Pacific/Honolulu', 'America/Detroit', 'America/Indiana/Indianapolis', 'America/Boise'] },
  { id: 'uy', name: "Uruguay", list: 'international', show: 'UYU', tz: ['America/Montevideo'] },
  { id: 'uz', name: "Uzbekistan", list: 'international', show: 'UZS', tz: ['Asia/Tashkent'] },
  { id: 'vu', name: "Vanuatu", list: 'international', show: 'VUV', tz: ['Pacific/Efate'] },
  { id: 've', name: "Venezuela", list: 'international', show: 'VES', tz: ['America/Caracas'] },
  { id: 'vn', name: "Vietnam", list: 'international', show: 'VND', tz: ['Asia/Ho_Chi_Minh', 'Asia/Saigon'] },
  { id: 'ye', name: "Yemen", list: 'international', show: 'YER', tz: ['Asia/Aden'] },
  { id: 'zm', name: "Zambia", list: 'international', show: 'ZMW', tz: ['Africa/Lusaka'] },
  { id: 'zw', name: "Zimbabwe", list: 'international', show: 'USD', tz: ['Africa/Harare'] },
  { id: 'xx', name: 'Another country', list: 'international', show: 'USD', tz: [] },
]

const STANDARD_LEVELS = [
  { id: 'primary', years: 'Years 1 to 6' }, { id: 'lower', years: 'Years 7 to 9' },
  { id: 'middle', years: 'Years 10 to 11' }, { id: 'upper', years: 'Years 12 to 13' },
]
const named = labels => STANDARD_LEVELS.map((l, i) => ({ ...l, label: labels[i] }))

export const PROGRAMMES = [
  { id: 'british', label: 'British (Cambridge or Pearson Edexcel)', boardFee: true,
    levels: named(['Primary', 'Lower Secondary', 'IGCSE', 'A Level, three subjects']) },
  { id: 'american', label: 'American', boardFee: false,
    levels: named(['Elementary', 'Middle School', 'High School, Grades 9 to 10', 'High School and AP, Grades 11 to 12']) },
  { id: 'ossd', label: 'Canadian (Ontario OSSD)', boardFee: false,
    levels: named(['Elementary', 'Middle School', 'OSSD Grades 9 to 10', 'OSSD Grades 11 to 12']) },
  { id: 'ib', label: 'International Baccalaureate', boardFee: false,
    levels: [
      { id: 'pyp',  label: 'Primary Years Programme', years: 'Years 1 to 6' },
      { id: 'myp1', label: 'Middle Years 1 to 3',     years: 'Years 7 to 9' },
      { id: 'myp4', label: 'Middle Years 4 to 5',     years: 'Years 10 to 11' },
      { id: 'dp',   label: 'Diploma years',           years: 'Years 12 to 13' },
    ] },
  { id: 'cbc', label: 'Kenya CBC Senior School', boardFee: false, termlyOnly: true,
    levels: [
      { id: 'cbc_online', label: 'Senior School, online',            years: 'Grades 10 to 12' },
      { id: 'cbc_centre', label: 'Senior School, at a Nairobi centre', years: 'Grades 10 to 12' },
    ] },
]

export const findCountry = id => COUNTRIES.find(c => c.id === id) || COUNTRIES[COUNTRIES.length - 1]

/** First guess at the country, from the browser's time zone. */
export function guessCountry(timeZone) {
  const hit = COUNTRIES.find(c => c.tz.includes(timeZone))
  return (hit || COUNTRIES[COUNTRIES.length - 1]).id
}

/** The programmes a price list offers (CBC is on the Kenya list only). */
export const programmesFor = listId =>
  PROGRAMMES.filter(p => p.levels.some(l => PRICE_LISTS[listId].term[l.id] != null))

export function findLevel(programmeId, levelId, listId = 'international') {
  const offered = programmesFor(listId)
  const programme = offered.find(p => p.id === programmeId) || offered[0]
  const level = programme.levels.find(l => l.id === levelId) || programme.levels[0]
  return { programme, level }
}

const roundTo = (n, step) => Math.round(n / step) * step

/**
 * Work out the fees for a family on one price list.
 *   children: [{ programme, level }]   plan: 'termly' | 'monthly'
 * With two children, 10% comes off the tuition of the child with the lower
 * fee; with three or more, 15% comes off every child's tuition.
 */
export function calculateFees(children, plan = 'termly', countryId = 'xx') {
  const country = findCountry(countryId)
  const list = PRICE_LISTS[country.list]
  const rows = children.map((c, i) => {
    const { programme, level } = findLevel(c.programme, c.level, country.list)
    return { i, programme, level, listTerm: list.term[level.id], discount: 0 }
  })
  if (rows.length >= 3) rows.forEach(r => { r.discount = SIBLING_FAMILY })
  else if (rows.length === 2) (rows[1].listTerm <= rows[0].listTerm ? rows[1] : rows[0]).discount = SIBLING_SECOND

  const total = { perMonth: 0, perTerm: 0, perYear: 0, monthly: false }
  const lines = rows.map(r => {
    const monthlyPlan = plan === 'monthly' && !r.programme.termlyOnly
    const termTuition = roundTo(r.listTerm * (1 - r.discount), list.step)
    const perMonth = monthlyPlan ? roundTo((termTuition / 3) * (1 + MONTHLY_SURCHARGE), list.step) : null
    const perTerm = monthlyPlan ? perMonth * 3 : termTuition
    const perYear = perTerm * TERMS_PER_YEAR
    total.perTerm += perTerm; total.perYear += perYear
    if (monthlyPlan) { total.perMonth += perMonth; total.monthly = true }
    return { ...r, monthlyPlan, perMonth, perTerm, perYear }
  })
  // The monthly figure is what leaves the family's account each month, so
  // a child billed termly is left out of it and noted separately.
  return {
    country, list, currency: list.currency, lines, total,
    assessment: lines.length * list.assessment,
    board: lines.filter(l => l.programme.boardFee).length * list.board,
    boardEach: list.board, assessmentEach: list.assessment,
  }
}

const SYMBOL = { KES: 'KSh ', UGX: 'USh ', TZS: 'TSh ' }

export const money = (amount, currency) => (SYMBOL[currency] || currency + ' ') + Math.round(amount).toLocaleString('en-US')

/** An approximate amount in another currency, rounded so it reads as an estimate. */
export function approx(amountUsd, currency, rates) {
  const rate = rates && rates[currency]
  if (!rate || currency === 'USD') return null
  const v = amountUsd * rate
  const step = v >= 1000000 ? 10000 : v >= 100000 ? 1000 : v >= 10000 ? 100 : v >= 1000 ? 10 : 1
  return money(roundTo(v, step), currency)
}

/**
 * The starting fee to state for a country, by its name: the Primary fee on
 * that country's list. Used where a page quotes one figure (structured
 * data, static pages), so it always agrees with the calculator.
 */
export function startingOffer(countryName) {
  const country = COUNTRIES.find(c => c.name.toLowerCase() === String(countryName || '').trim().toLowerCase())
  const list = PRICE_LISTS[(country && country.list) || 'international']
  const term = list.term.primary
  if (list.currency === 'USD') {
    const month = Math.round(term / 3)
    return { price: month, currency: 'USD', unitCode: 'MON', unitText: 'month',
      text: 'From USD ' + month.toLocaleString('en-US') + '/month for Primary, payable termly; varies by curriculum and level' }
  }
  return { price: term, currency: list.currency, unitCode: null, unitText: 'term',
    text: 'From ' + money(term, list.currency) + ' a term for Primary, payable termly; varies by curriculum and level' }
}

/** The same, as a schema.org Offer. */
export function startingOfferLd(countryName) {
  const o = startingOffer(countryName)
  const spec = { '@type': 'UnitPriceSpecification', price: o.price, priceCurrency: o.currency, unitText: o.unitText }
  if (o.unitCode) spec.unitCode = o.unitCode
  return { '@type': 'Offer', price: o.price, priceCurrency: o.currency, description: o.text, priceSpecification: spec }
}
