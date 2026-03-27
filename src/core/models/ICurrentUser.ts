import type { IUserInfo } from './IUserInfo';

export interface ICurrentUser extends IUserInfo {
  id?: number;
  displayName: string;
  email: string;
  loginName: string;
}

export default ICurrentUser;
