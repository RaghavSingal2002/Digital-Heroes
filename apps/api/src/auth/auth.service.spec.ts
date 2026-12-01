
import {
  BadRequestException,
  UnauthorizedException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { AuthService } from './auth.service';
import { PrismaService } from '../prisma/prisma.service';

jest.mock('@supabase/supabase-js', () => ({
  createClient: jest.fn(),
}));

import { createClient } from '@supabase/supabase-js';

describe('AuthService', () => {
  let service: AuthService;
  let prisma: any;
  let supabase: any;

  const userId = 'user-123';

  const databaseUser = {
    id: userId,
    email: 'test@example.com',
    fullName: 'Test Customer',
    role: 'CUSTOMER',
    isActive: true,
    password: 'must-not-be-returned',
  };

  const session = {
    access_token: 'access-token',
    refresh_token: 'refresh-token',
  };

  beforeEach(async () => {
    supabase = {
      auth: {
        signUp: jest.fn(),
        signInWithPassword: jest.fn(),
        getUser: jest.fn(),
      },
    };

    (createClient as jest.Mock).mockReturnValue(supabase);

    prisma = {
      user: {
        upsert: jest.fn(),
        findUnique: jest.fn(),
      },
    };

    process.env.SUPABASE_URL = 'https://example.supabase.co';
    process.env.SUPABASE_ANON_KEY = 'test-anon-key';

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        {
          provide: PrismaService,
          useValue: prisma,
        },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('register', () => {
    const dto = {
      fullName: ' Test Customer ',
      email: ' TEST@EXAMPLE.COM ',
      password: 'password123',
    };

    it('should register a user and normalize email', async () => {
      supabase.auth.signUp.mockResolvedValue({
        data: {
          user: {
            id: userId,
            email: 'test@example.com',
          },
          session,
        },
        error: null,
      });

      prisma.user.upsert.mockResolvedValue(databaseUser);

      const result = await service.register(dto as any);

      expect(supabase.auth.signUp).toHaveBeenCalledWith({
        email: 'test@example.com',
        password: 'password123',
        options: {
          data: {
            full_name: 'Test Customer',
          },
        },
      });

      expect(prisma.user.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: userId },
          create: expect.objectContaining({
            id: userId,
            email: 'test@example.com',
            fullName: 'Test Customer',
          }),
        }),
      );

      expect(result.message).toBe('Registration successful.');
      expect(result.requiresEmailConfirmation).toBe(false);
      expect(result.accessToken).toBe('access-token');
      expect(result.refreshToken).toBe('refresh-token');
      expect(result.user).not.toHaveProperty('password');
    });

    it('should handle registration requiring email confirmation', async () => {
      supabase.auth.signUp.mockResolvedValue({
        data: {
          user: {
            id: userId,
            email: 'test@example.com',
          },
          session: null,
        },
        error: null,
      });

      prisma.user.upsert.mockResolvedValue(databaseUser);

      const result = await service.register(dto as any);

      expect(result.requiresEmailConfirmation).toBe(true);
      expect(result.accessToken).toBeNull();
      expect(result.refreshToken).toBeNull();
      expect(result.message).toContain('verify your email');
    });

    it('should reject an invalid registration response', async () => {
      supabase.auth.signUp.mockResolvedValue({
        data: {
          user: null,
          session: null,
        },
        error: null,
      });

      await expect(
        service.register(dto as any),
      ).rejects.toThrow('Registration failed.');
    });

    it('should reject Supabase registration errors', async () => {
      supabase.auth.signUp.mockResolvedValue({
        data: {
          user: null,
          session: null,
        },
        error: {
          message: 'Email already registered',
        },
      });

      await expect(
        service.register(dto as any),
      ).rejects.toThrow(
        new BadRequestException('Email already registered'),
      );
    });

    it('should reject a missing name or email', async () => {
      await expect(
        service.register({
          ...dto,
          fullName: ' ',
        } as any),
      ).rejects.toThrow('Name and email are required.');

      expect(supabase.auth.signUp).not.toHaveBeenCalled();
    });

    it('should reject a password shorter than eight characters', async () => {
      await expect(
        service.register({
          ...dto,
          password: '1234567',
        } as any),
      ).rejects.toThrow(
        'Password must contain at least 8 characters.',
      );

      expect(supabase.auth.signUp).not.toHaveBeenCalled();
    });
  });

  describe('login', () => {
    const dto = {
      email: ' TEST@EXAMPLE.COM ',
      password: 'password123',
    };

    it('should log in an active user successfully', async () => {
      supabase.auth.signInWithPassword.mockResolvedValue({
        data: {
          user: {
            id: userId,
            email: 'test@example.com',
          },
          session,
        },
        error: null,
      });

      prisma.user.upsert.mockResolvedValue(databaseUser);

      const result = await service.login(dto as any);

      expect(supabase.auth.signInWithPassword).toHaveBeenCalledWith({
        email: 'test@example.com',
        password: 'password123',
      });

      expect(result.message).toBe('Login successful.');
      expect(result.accessToken).toBe('access-token');
      expect(result.refreshToken).toBe('refresh-token');
      expect(result.user).not.toHaveProperty('password');
    });

    it('should reject invalid credentials', async () => {
      supabase.auth.signInWithPassword.mockResolvedValue({
        data: {
          user: null,
          session: null,
        },
        error: {
          message: 'Invalid login credentials',
        },
      });

      await expect(
        service.login(dto as any),
      ).rejects.toThrow(
        new UnauthorizedException('Invalid email or password.'),
      );
    });

    it('should reject an inactive account', async () => {
      supabase.auth.signInWithPassword.mockResolvedValue({
        data: {
          user: {
            id: userId,
            email: 'test@example.com',
          },
          session,
        },
        error: null,
      });

      prisma.user.upsert.mockResolvedValue({
        ...databaseUser,
        isActive: false,
      });

      await expect(
        service.login(dto as any),
      ).rejects.toThrow(
        'Your account has been deactivated.',
      );
    });

    it('should reject an authenticated user without an email', async () => {
      supabase.auth.signInWithPassword.mockResolvedValue({
        data: {
          user: {
            id: userId,
            email: null,
          },
          session,
        },
        error: null,
      });

      await expect(
        service.login(dto as any),
      ).rejects.toThrow(
        'Authenticated user has no email address.',
      );
    });

    it('should reject missing email or password', async () => {
      await expect(
        service.login({
          email: '',
          password: '',
        } as any),
      ).rejects.toThrow(
        'Email and password are required.',
      );

      expect(supabase.auth.signInWithPassword).not.toHaveBeenCalled();
    });
  });

  describe('validateAccessToken', () => {
    it('should validate a token and return the database user', async () => {
      supabase.auth.getUser.mockResolvedValue({
        data: {
          user: {
            id: userId,
            user_metadata: {
              role: 'ADMIN',
            },
          },
        },
        error: null,
      });

      prisma.user.findUnique.mockResolvedValue(databaseUser);

      const result = await service.validateAccessToken('access-token');

      expect(prisma.user.findUnique).toHaveBeenCalledWith({
        where: { id: userId },
      });

      expect(result.role).toBe('CUSTOMER');
      expect(result).not.toHaveProperty('password');
    });

    it('should reject an empty access token', async () => {
      await expect(
        service.validateAccessToken('  '),
      ).rejects.toThrow('Access token is required.');

      expect(supabase.auth.getUser).not.toHaveBeenCalled();
    });

    it('should reject an invalid or expired token', async () => {
      supabase.auth.getUser.mockResolvedValue({
        data: { user: null },
        error: {
          message: 'Invalid token',
        },
      });

      await expect(
        service.validateAccessToken('invalid-token'),
      ).rejects.toThrow(
        'Invalid or expired access token.',
      );
    });

    it('should reject a user missing from the database', async () => {
      supabase.auth.getUser.mockResolvedValue({
        data: {
          user: { id: userId },
        },
        error: null,
      });

      prisma.user.findUnique.mockResolvedValue(null);

      await expect(
        service.validateAccessToken('access-token'),
      ).rejects.toThrow('User account is unavailable.');
    });

    it('should reject an inactive user', async () => {
      supabase.auth.getUser.mockResolvedValue({
        data: {
          user: { id: userId },
        },
        error: null,
      });

      prisma.user.findUnique.mockResolvedValue({
        ...databaseUser,
        isActive: false,
      });

      await expect(
        service.validateAccessToken('access-token'),
      ).rejects.toThrow('User account is unavailable.');
    });
  });
});
