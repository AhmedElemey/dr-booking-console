import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { TranslateLoader, provideTranslateService } from '@ngx-translate/core';

import { routes } from './app.routes';
import { authInterceptor } from './core/auth/auth.interceptor';
import { PlatformService } from './core/config/platform.service';
import { errorInterceptor } from './core/http/error.interceptor';
import { languageInterceptor } from './core/http/language.interceptor';
import { LanguageService } from './core/i18n/language.service';
import { PlatformTranslateLoader } from './core/i18n/platform-loader';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding()),
    // The error interceptor sits outside the auth interceptor, so a refused session is reported once.
    provideHttpClient(withInterceptors([errorInterceptor, languageInterceptor, authInterceptor])),
    provideTranslateService({
      loader: { provide: TranslateLoader, useClass: PlatformTranslateLoader },
      fallbackLang: 'en',
    }),
    // The platform name must be known before the translations are filled in.
    provideAppInitializer(async () => {
      const platform = inject(PlatformService);
      const languages = inject(LanguageService);
      await platform.load();
      await new Promise<void>((resolve) =>
        languages.use(languages.stored()).subscribe(() => resolve()),
      );
    }),
  ],
};
