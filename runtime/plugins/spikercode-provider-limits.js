import {Effect} from 'effect';
import limits from '__LIMITS_MODULE_URL__';
export default {id:'spikercode.provider-limits',effect:ctx=>Effect.gen(function*(){
  const guard=limits.createGuard();
  yield* ctx.session.hook('experimental.model.resolve',input=>Effect.sync(()=>guard.resolve(input)));
  yield* ctx.session.hook('http.request',input=>Effect.sync(()=>guard.before(input)));
  yield* ctx.session.hook('http.response',input=>Effect.sync(()=>guard.after(input)));
  yield* ctx.session.hook('retry',input=>Effect.sync(()=>guard.retry(input)));
})};
