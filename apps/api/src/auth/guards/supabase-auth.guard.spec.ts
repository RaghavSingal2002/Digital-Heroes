
import { Test, TestingModule } from '@nestjs/testing';
import { UnauthorizedException } from '@nestjs/common';
import { SupabaseAuthGuard } from './supabase-auth.guard';
import { AuthService } from '../auth.service';

describe('SupabaseAuthGuard', () => {
  let guard: SupabaseAuthGuard;

  const mockAuthService = {
    validateAccessToken: jest.fn(),
  };

  const createContext = (authorization?: string) => {
    const request: any = {
      headers: {},
    };

    if (authorization !== undefined) {
      request.headers.authorization = authorization;
    }

    return {
      request,
      context: {
        switchToHttp: () => ({
          getRequest: () => request,
        }),
      } as any,
    };
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SupabaseAuthGuard,
        {
          provide: AuthService,
          useValue: mockAuthService,
        },
      ],
    }).compile();

    guard = module.get<SupabaseAuthGuard>(SupabaseAuthGuard);
  });

  it('should reject requests without an authorization header', async () => {
    const { context } = createContext();

    await expect(guard.canActivate(context)).rejects.toThrow(
      UnauthorizedException,
    );

    expect(mockAuthService.validateAccessToken).not.toHaveBeenCalled();
  });

  it('should reject an invalid authorization format', async () => {
    const { context } = createContext('Basic abc123');

    await expect(guard.canActivate(context)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('should reject an empty bearer token', async () => {
    const { context } = createContext('Bearer    ');

    await expect(guard.canActivate(context)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('should reject an invalid or expired token', async () => {
    const { context } = createContext('Bearer invalid-token');

    mockAuthService.validateAccessToken.mockRejectedValue(
      new UnauthorizedException('Invalid or expired token.'),
    );

    await expect(guard.canActivate(context)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('should authenticate a valid token and attach the user', async () => {
    const { context, request } = createContext('Bearer valid-token');

    const user = {
      id: 'user-123',
      email: 'customer@example.com',
      role: 'CUSTOMER',
      isActive: true,
    };

    mockAuthService.validateAccessToken.mockResolvedValue(user);

    await expect(guard.canActivate(context)).resolves.toBe(true);

    expect(mockAuthService.validateAccessToken).toHaveBeenCalledWith(
      'valid-token',
    );

    expect(request.user).toEqual(user);
  });
});
