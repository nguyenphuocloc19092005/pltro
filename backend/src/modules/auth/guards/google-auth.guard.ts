import { Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

/** Starts the Google OAuth2 redirect and handles the callback. */
@Injectable()
export class GoogleAuthGuard extends AuthGuard('google') {
  constructor() {
    super({ session: false, prompt: 'select_account' });
  }
}
