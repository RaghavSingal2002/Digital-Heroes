import { AdminGuard } from '../../products/guards/admin.guard';
import { ForbiddenException } from '@nestjs/common';

describe('AdminGuard', () => {
  let guard: AdminGuard;

  const createContext = (user?: any) => {
    const request = { user };

    return {
      context: {
        switchToHttp: () => ({
          getRequest: () => request,
        }),
      } as any,
    };
  };

  beforeEach(() => {
    guard = new AdminGuard();
  });

  it('should allow an administrator', () => {
    const { context } = createContext({
      id: 'admin-123',
      role: 'ADMIN',
    });

    expect(guard.canActivate(context)).toBe(true);
  });

  it('should reject a normal customer', () => {
    const { context } = createContext({
      id: 'customer-123',
      role: 'CUSTOMER',
    });

    expect(() => guard.canActivate(context)).toThrow(
      ForbiddenException,
    );
  });

  it('should reject a request without a user', () => {
    const { context } = createContext();

    expect(() => guard.canActivate(context)).toThrow(
      ForbiddenException,
    );
  });

  it('should reject a non-admin inactive user', () => {
    const { context } = createContext({
      id: 'customer-123',
      role: 'CUSTOMER',
      isActive: false,
    });

    expect(() => guard.canActivate(context)).toThrow(
      ForbiddenException,
    );
  });
});
