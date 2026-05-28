import { Injectable, Logger } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';

export interface EmailTemplate {
  name: string;
  subject: string;
  html: string;
}

export interface TemplateContext {
  [key: string]: string | number | boolean | null | undefined;
}

/**
 * Email Template Engine Service.
 * Loads HTML templates from the templates directory and renders them with variable substitution.
 * Supports {{VARIABLE_NAME}} syntax for template variables.
 */
@Injectable()
export class EmailTemplateEngine {
  private readonly logger = new Logger(EmailTemplateEngine.name);
  private readonly templatesPath = EmailTemplateEngine.resolveTemplatesPath();
  private templateCache: Map<string, string> = new Map();

  constructor() {
    this.preloadTemplates();
  }

  /**
   * Resolve templates directory across the layouts we care about:
   *   - dist/src/modules/notifications/templates/  (ts-compiled + nest-cli assets nested under src)
   *   - dist/modules/notifications/templates/      (nest-cli assets copied without the src/ prefix)
   *   - src/modules/notifications/templates/       (ts-node / non-built dev runs)
   */
  private static resolveTemplatesPath(): string {
    const candidates = [
      path.join(__dirname, 'templates'),
      path.resolve(
        __dirname,
        '..',
        '..',
        'modules',
        'notifications',
        'templates',
      ),
      path.resolve(
        process.cwd(),
        'dist',
        'modules',
        'notifications',
        'templates',
      ),
      path.resolve(
        process.cwd(),
        'src',
        'modules',
        'notifications',
        'templates',
      ),
    ];
    for (const candidate of candidates) {
      if (fs.existsSync(candidate)) {
        return candidate;
      }
    }
    return candidates[0];
  }

  /**
   * Preload all templates into memory cache
   */
  private preloadTemplates(): void {
    try {
      if (!fs.existsSync(this.templatesPath)) {
        this.logger.warn(
          `Templates directory not found: ${this.templatesPath}`,
        );
        return;
      }

      const files = fs
        .readdirSync(this.templatesPath)
        .filter((f) => f.endsWith('.template.html'));
      this.logger.log(
        `Preloading ${files.length} email templates from ${this.templatesPath}`,
      );

      for (const file of files) {
        const filePath = path.join(this.templatesPath, file);
        const content = fs.readFileSync(filePath, 'utf-8');
        const templateName = file.replace('.template.html', '');
        this.templateCache.set(templateName, content);
      }
    } catch (error) {
      this.logger.error(
        `Failed to preload templates: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  /**
   * Render a template with provided context variables
   * @param templateName - Name of the template (without .template.html extension)
   * @param context - Object containing variables to substitute in template
   * @returns Rendered HTML string
   */
  renderTemplate(templateName: string, context: TemplateContext = {}): string {
    let template = this.templateCache.get(templateName);

    if (!template) {
      try {
        const filePath = path.join(
          this.templatesPath,
          `${templateName}.template.html`,
        );
        template = fs.readFileSync(filePath, 'utf-8');
        this.templateCache.set(templateName, template);
      } catch (error) {
        this.logger.error(`Template not found: ${templateName}`);
        throw new Error(`Email template "${templateName}" not found`);
      }
    }

    // Replace all {{VARIABLE}} patterns with context values
    let rendered = template;
    const variablePattern = /\{\{([A-Z_]+)\}\}/g;

    rendered = rendered.replace(variablePattern, (match, variableName) => {
      const value = context[variableName];

      if (value === null || value === undefined) {
        this.logger.warn(
          `Template variable not provided: {{${variableName}}} in template: ${templateName}`,
        );
        return match; // Return original placeholder if variable not found
      }

      return String(value);
    });

    return rendered;
  }

  /**
   * Get email subject based on template name
   * @param templateName - Name of the template
   * @returns Email subject
   */
  getEmailSubject(templateName: string, context?: TemplateContext): string {
    const subjects: { [key: string]: string } = {
      welcome: 'Welcome to Typhonic Data Hub!',
      'otp-verification': 'Your Typhonic Data Hub Verification OTP',
      'password-reset': 'Reset Your Typhonic Data Hub Password',
      'password-reset-success': 'Your Password Has Been Successfully Reset',
      'data-purchase': '📱 Data Bundle Purchase Confirmation',
      'order-confirmation': 'Order Confirmation - {{ORDER_ID}}',
      'payment-confirmation': 'Payment Confirmed - GHS {{AMOUNT}}',
      'bundle-activation': '🚀 Your Data Bundle is Now Active!',
    };

    let subject = subjects[templateName] || 'Telecom Fintech Notification';

    // Replace variables in subject if context provided
    if (context) {
      const variablePattern = /\{\{([A-Z_]+)\}\}/g;
      subject = subject.replace(variablePattern, (match, variableName) => {
        const value = context[variableName];
        return value !== null && value !== undefined ? String(value) : match;
      });
    }

    return subject;
  }

  /**
   * Get all available template names
   * @returns Array of template names
   */
  getAvailableTemplates(): string[] {
    return Array.from(this.templateCache.keys());
  }

  /**
   * Check if a template exists
   * @param templateName - Name of the template
   * @returns boolean
   */
  templateExists(templateName: string): boolean {
    return this.templateCache.has(templateName);
  }
}
