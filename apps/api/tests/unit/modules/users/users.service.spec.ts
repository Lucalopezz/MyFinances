import { UsersService } from 'src/modules/users/users.service';
import { UsersRepository } from 'src/modules/users/repositories/users.repository';
import { UpdateUserSchema } from 'src/modules/users/dto/update-user.dto';

describe('UsersService', () => {
  it('keeps public create and update responses without exposing password hashes', async () => {
    const publicUser = {
      id: '64f000000000000000000001',
      name: 'Maria',
      email: 'maria@example.com',
      emailNotificationsEnabled: false,
      createdAt: new Date(),
    };
    const create = jest.fn(async () => publicUser);
    const findUnique = jest.fn(async () => publicUser);
    const update = jest.fn(async ({ data }) => ({
      id: publicUser.id,
      name: data.name ?? publicUser.name,
      email: publicUser.email,
      emailNotificationsEnabled:
        data.emailNotificationsEnabled ?? publicUser.emailNotificationsEnabled,
    }));
    const hash = jest.fn(async () => 'hashed-password');
    const service = new UsersService(
      new UsersRepository({ user: { create, findUnique, update } } as never),
      { hash } as never,
    );

    expect(
      await service.create({
        name: 'Maria',
        email: publicUser.email,
        password: 'secret',
      }),
    ).toEqual({ message: 'Usuário criado com sucesso', user: publicUser });
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          name: 'Maria',
          email: publicUser.email,
          password: 'hashed-password',
        },
        select: {
          id: true,
          name: true,
          email: true,
          emailNotificationsEnabled: true,
          createdAt: true,
        },
      }),
    );
    expect(
      await service.update(publicUser.id, { name: 'Maria Silva' }),
    ).toEqual({
      message: 'Usuário atualizado com sucesso',
      user: {
        id: publicUser.id,
        name: 'Maria Silva',
        email: publicUser.email,
        emailNotificationsEnabled: false,
      },
    });
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: publicUser.id },
        data: { name: 'Maria Silva' },
        select: {
          id: true,
          name: true,
          email: true,
          emailNotificationsEnabled: true,
        },
      }),
    );
  });

  it('permite ativar e desativar emailNotificationsEnabled via UpdateUserSchema e UsersService', async () => {
    const parsed = UpdateUserSchema.safeParse({
      emailNotificationsEnabled: true,
    });
    expect(parsed.success).toBe(true);

    const findUnique = jest.fn(async () => ({
      id: '64f000000000000000000001',
      name: 'Maria',
      email: 'maria@example.com',
      emailNotificationsEnabled: false,
      createdAt: new Date(),
    }));
    const update = jest.fn(async ({ data }) => ({
      id: '64f000000000000000000001',
      name: 'Maria',
      email: 'maria@example.com',
      emailNotificationsEnabled: Boolean(data.emailNotificationsEnabled),
    }));
    const service = new UsersService(
      new UsersRepository({ user: { findUnique, update } } as never),
      { hash: jest.fn() } as never,
    );

    const updated = await service.update('64f000000000000000000001', {
      emailNotificationsEnabled: true,
    } as never);
    expect(updated.user).toMatchObject({ emailNotificationsEnabled: true });
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { emailNotificationsEnabled: true },
      }),
    );
  });
});
