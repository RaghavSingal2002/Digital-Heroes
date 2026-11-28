
import {
  Injectable,
  UnauthorizedException,
  BadRequestException,
} from '@nestjs/common';

import {
  createClient,
  SupabaseClient,
} from '@supabase/supabase-js';

import { PrismaService } from '../prisma/prisma.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';

@Injectable()
export class AuthService {
  private readonly supabase: SupabaseClient;

  constructor(private readonly prisma: PrismaService) {
    const url = process.env.SUPABASE_URL;
    const anonKey = process.env.SUPABASE_ANON_KEY;

    if (!url || !anonKey) {
      throw new Error(
        'SUPABASE_URL or SUPABASE_ANON_KEY is missing.',
      );
    }

    this.supabase = createClient(url, anonKey);
  }

  // Normalize email addresses
  private normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
  }

  // Return only fields safe to expose to the frontend
  private toPublicUser(user: {
    id: string;
    email: string;
    fullName: string | null;
    role: string;
    isActive: boolean;
  }) {
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      isActive: user.isActive,
    };
  }

  // ---------------- REGISTER ----------------

  async register(dto: RegisterDto) {
    const email = this.normalizeEmail(dto.email);
    const fullName = dto.fullName?.trim();

    if (!email || !fullName) {
      throw new BadRequestException(
        'Name and email are required.',
      );
    }

    if (!dto.password || dto.password.length < 8) {
      throw new BadRequestException(
        'Password must contain at least 8 characters.',
      );
    }

    const { data, error } =
      await this.supabase.auth.signUp({
        email,
        password: dto.password,
        options: {
          data: {
            full_name: fullName,
          },
        },
      });

    if (error) {
      throw new BadRequestException(error.message);
    }

    if (!data.user || !data.user.email) {
      throw new BadRequestException(
        'Registration failed.',
      );
    }

    const user = await this.prisma.user.upsert({
      where: {
        id: data.user.id,
      },
      create: {
        id: data.user.id,
        email: data.user.email,
        fullName,
      },
      update: {
        email: data.user.email,
        fullName,
      },
    });

    return {
      message: data.session
        ? 'Registration successful.'
        : 'Registration successful. Please verify your email.',

      requiresEmailConfirmation: !data.session,

      user: this.toPublicUser(user),

      accessToken: data.session?.access_token ?? null,

      refreshToken: data.session?.refresh_token ?? null,
    };
  }

  // ---------------- LOGIN ----------------

  async login(dto: LoginDto) {
    const email = this.normalizeEmail(dto.email);

    if (!email || !dto.password) {
      throw new BadRequestException(
        'Email and password are required.',
      );
    }

    const { data, error } =
      await this.supabase.auth.signInWithPassword({
        email,
        password: dto.password,
      });

    if (error || !data.user || !data.session) {
      throw new UnauthorizedException(
        'Invalid email or password.',
      );
    }

    if (!data.user.email) {
      throw new UnauthorizedException(
        'Authenticated user has no email address.',
      );
    }

    const user = await this.prisma.user.upsert({
      where: {
        id: data.user.id,
      },
      create: {
        id: data.user.id,
        email: data.user.email,
        fullName:
          data.user.user_metadata?.full_name || 'Customer',
      },
      update: {
        email: data.user.email,
      },
    });

    if (!user.isActive) {
      throw new UnauthorizedException(
        'Your account has been deactivated.',
      );
    }

    return {
      message: 'Login successful.',

      accessToken: data.session.access_token,

      refreshToken: data.session.refresh_token,

      user: this.toPublicUser(user),
    };
  }

  // ---------------- VERIFY ACCESS TOKEN ----------------

  async validateAccessToken(accessToken: string) {
    if (!accessToken || !accessToken.trim()) {
      throw new UnauthorizedException(
        'Access token is required.',
      );
    }

    const { data, error } =
      await this.supabase.auth.getUser(accessToken);

    if (error || !data.user) {
      throw new UnauthorizedException(
        'Invalid or expired access token.',
      );
    }

    const user = await this.prisma.user.findUnique({
      where: {
        id: data.user.id,
      },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException(
        'User account is unavailable.',
      );
    }

    // Role is obtained from the database, not JWT metadata.
    return this.toPublicUser(user);
  }
}
