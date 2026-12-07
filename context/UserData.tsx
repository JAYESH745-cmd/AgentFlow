import { createContext, type Dispatch, type SetStateAction } from "react";
import type { Doc } from '@/convex/_generated/dataModel';

export const UserDetails = createContext<{ userDetails: Doc<'UserTable'> | null; setUserDetails: Dispatch<SetStateAction<Doc<'UserTable'> | null>> }>({ userDetails: null, setUserDetails: () => {} });
