import { napster, type Paged, type StockCompanion } from "./_api";

/**
 * Non-destructive key check: GET /public/companions/napster-stock (read-only,
 * documented in Authentication as the example authenticated request).
 */
const { status, data } = await napster<Paged<StockCompanion>>("GET", "/public/companions/napster-stock?pageSize=1");
console.log(`✓ API key accepted (HTTP ${status}). Stock catalog reports ${data.totalCount} companions.`);
