
 // Regional cost presets for Plimsoll.
 // Electricity: IEA 2024 large-industrial benchmarks.
 // Colocation: published 2025 Q1 wholesale asking-rent ranges.
 // Single values are midpoints of published ranges, not direct quotes.

export const REGIONAL_COSTS = [
{
    id: 'us',
    name: 'United States',
    kwhCost: 0.045,
    spacePerKwMonth: 200,
    electricity: {
    source: 'International Energy Agency — Electricity 2025',
    year: '2024',
    basis: 'Large industrial customers: $45/MWh',
    url: 'https://www.iea.org/data-and-statistics/charts/estimated-final-electricity-price-for-large-industrial-customers-in-energy-intensive-industries-2019-2024'
    },
    colocation: {
    source: 'CBRE / CPG — Data Centre Commercial & Beyond',
    year: '2025 Q1',
    basis: 'Northern Virginia: $175–225/kW/month; midpoint',
    url: 'https://cpgcorp.com.sg/wp-content/uploads/2025/11/Data-Center-Commercial-and-Beyond-A-Global-View_PublishedNov2025.pdf'
    }
},
{
    id: 'germany',
    name: 'Germany',
    kwhCost: 0.092,
    spacePerKwMonth: 235,
    electricity: {
    source: 'International Energy Agency — Electricity 2025',
    year: '2024',
    basis: 'Large industrial customers: $92/MWh',
    url: 'https://www.iea.org/data-and-statistics/charts/estimated-final-electricity-price-for-large-industrial-customers-in-energy-intensive-industries-2019-2024'
    },
    colocation: {
    source: 'CBRE / CPG — Data Centre Commercial & Beyond',
    year: '2025 Q1',
    basis: 'Frankfurt: $220–250/kW/month; midpoint',
    url: 'https://cpgcorp.com.sg/wp-content/uploads/2025/11/Data-Center-Commercial-and-Beyond-A-Global-View_PublishedNov2025.pdf'
    }
},
{
    id: 'eu',
    name: 'EU (Paris reference)',
    kwhCost: 0.073,
    spacePerKwMonth: 167.5,
    electricity: {
    source: 'International Energy Agency — Electricity 2025',
    year: '2024',
    basis: 'France large industrial customers: $73/MWh',
    url: 'https://www.iea.org/data-and-statistics/charts/estimated-final-electricity-price-for-large-industrial-customers-in-energy-intensive-industries-2019-2024'
    },
    colocation: {
    source: 'CBRE / CPG — Data Centre Commercial & Beyond',
    year: '2025 Q1',
    basis: 'Paris: $155–180/kW/month; midpoint',
url: 'https://cpgcorp.com.sg/wp-content/uploads/2025/11/Data-Center-Commercial-and-Beyond-A-Global-View_PublishedNov2025.pdf'
    }
},
{
id: 'india',
name: 'India (Chennai reference)',
kwhCost: 0.062,
spacePerKwMonth: 91.8,
electricity: {
    source: 'International Energy Agency — Electricity 2025',
    year: '2024',
    basis: 'Large industrial customers: $62/MWh',
    url: 'https://www.iea.org/data-and-statistics/charts/estimated-final-electricity-price-for-large-industrial-customers-in-energy-intensive-industries-2019-2024'
},
colocation: {
    source: 'Cushman & Wakefield — India Data Centre Market Overview',
    year: '2025 H1',
    basis: 'Chennai, 250 kW–1 MW: ₹7,500–8,500/kW/month; midpoint converted using RBI 2025 annual average ₹87.1661/USD',
    url: 'https://assets.cushmanwakefield.com/-/media/cw/apac/india/insights/indiadatacentreupdateh12025v4.pdf',
    exchangeRateUrl: 'https://www.rbi.org.in/scripts/PublicationsView.aspx?id=23957'
}
}
]