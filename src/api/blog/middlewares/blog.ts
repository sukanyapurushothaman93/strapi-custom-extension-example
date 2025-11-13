import { Core } from "@strapi/strapi";

export default ({ strapi }: { strapi: Core.Strapi }) => {
    return async (ctx: any, next: () => Promise<void>) => {
        let query = { ...ctx.query };

        if (!query.populate) {
            query.populate = {
               categories: {
                populate: true
               }
            }
        }
        ctx.query = query;
        await next();
    };
};