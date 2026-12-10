export const AREA_MISMATCH_COST = 30
export const RATING_COST_PER_POINT = 10
export const NOT_AVAILABLE_NOW_COST = 25
export const MAX_SUGGESTIONS = 3

export function suggestionCost(craftsman, request) {
  const area = craftsman.area === request.area ? 0 : AREA_MISMATCH_COST
  const average = craftsman.rating ? craftsman.rating.average : 0
  const rating = (5 - average) * RATING_COST_PER_POINT
  const availability = craftsman.availableNow ? 0 : NOT_AVAILABLE_NOW_COST
  return { total: area + rating + availability, area, rating, availability }
}

export function rankCraftsmen(request, craftsmen) {
  const ranked = []
  for (const craftsman of craftsmen) {
    if (!craftsman.verified) continue
    if (craftsman.trade !== request.trade) continue
    ranked.push({ craftsman, cost: suggestionCost(craftsman, request) })
  }
  ranked.sort((a, b) => {
    if (a.cost.total !== b.cost.total) return a.cost.total - b.cost.total
    return (b.craftsman.completedJobs || 0) - (a.craftsman.completedJobs || 0)
  })
  return ranked.slice(0, MAX_SUGGESTIONS)
}
