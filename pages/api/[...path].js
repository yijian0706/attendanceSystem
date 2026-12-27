// The online demo. next.config.ts only lets requests through to here when NEXT_PUBLIC_DEMO is set.
import { visit } from "../../demo";

// The office is in Johor Bahru, the server is not: "today" and "late" follow the office clock.
process.env.TZ = "Asia/Kuala_Lumpur";

export const config = { api: { bodyParser: false, externalResolver: true } };
export default visit;
