import { serve } from "https://deno.land/std@0.208.0/http/server.ts";
import { handleSuperFreteCallbackReadiness } from "../_shared/superfrete-callback-readiness.ts";

serve(handleSuperFreteCallbackReadiness);
