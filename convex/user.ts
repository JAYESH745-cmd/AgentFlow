import { mutation } from "./_generated/server";
import { v } from "convex/values";

export const CreateNewUser = mutation({

    args:{
        name:v.string(),
        email:v.string()
    },
    handler:async(ctx , args)=>{
        const identity = await ctx.auth.getUserIdentity();
        if (!identity) throw new Error("Unauthenticated");
        const existing = await ctx.db.query("UserTable")
          .filter(q => q.eq(q.field("authSubject"), identity.tokenIdentifier)).first();
        if (existing) return existing;

        // Link legacy records only when the identity provider confirms the email.
        if (!identity.email || !identity.emailVerified) {
          throw new Error("A verified email is required to initialize your account");
        }
        const user = await ctx.db.query("UserTable")
        .filter((q)=>q.eq(q.field("email"),identity.email!))
        .collect();
        if (user.length > 1) throw new Error("Multiple accounts share this email");
        if (user[0]) {
            if (user[0].authSubject) throw new Error("Account already linked");
            await ctx.db.patch(user[0]._id, { authSubject: identity.tokenIdentifier });
            return await ctx.db.get(user[0]._id);
        }
        //if not exists 
        if(user?.length ===0){
            const userData={
                name:args?.name,
                email:identity.email,
                authSubject: identity.tokenIdentifier,
                token:2
            }
            const id = await ctx.db.insert('UserTable',userData);
            return await ctx.db.get(id);
    }
    return user[0];
    }
})
