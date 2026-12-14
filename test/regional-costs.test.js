
import test from 'node:test'
import assert from 'node:assert/strict'
import { REGIONAL_COSTS } from '../client/src/regionalCosts.js'

test('regional cost presets have unique IDs and valid values', () => {
assert.ok(REGIONAL_COSTS.length >= 4)

const ids = REGIONAL_COSTS.map((region) => region.id)
assert.equal(new Set(ids).size, ids.length)

for (const region of REGIONAL_COSTS) {
    assert.ok(region.name)
    assert.ok(region.kwhCost > 0)
    assert.ok(region.spacePerKwMonth > 0)
    assert.ok(region.electricity.source)
    assert.ok(region.electricity.year)
    assert.ok(region.electricity.url.startsWith('https://'))
    assert.ok(region.colocation.source)
    assert.ok(region.colocation.year)
    assert.ok(region.colocation.url.startsWith('https://'))
}
})

test('regional cost presets include the expected regions', () => {
const ids = REGIONAL_COSTS.map((region) => region.id)

assert.ok(ids.includes('us'))
assert.ok(ids.includes('germany'))
assert.ok(ids.includes('eu'))
assert.ok(ids.includes('india'))
})
