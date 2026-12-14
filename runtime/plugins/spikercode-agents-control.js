import { Effect } from 'effect';
import control from '__FILTER_MODULE_URL__';
export default {id:'spikercode.agents-control',effect:ctx=>Effect.gen(function*(){for(const name of ['context','compaction','generate','title'])yield* ctx.session.hook(name,input=>Effect.sync(()=>control.filterRequest(input)));})};
