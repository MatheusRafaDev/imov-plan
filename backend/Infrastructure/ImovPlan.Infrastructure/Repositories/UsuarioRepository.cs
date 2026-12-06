using System.Collections.Generic;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using MongoDB.Bson;
using ImovPlan.Domain.Entities;
using ImovPlan.Domain.Interfaces;
using ImovPlan.Infrastructure.Data;

namespace ImovPlan.Infrastructure.Repositories
{
    public class UsuarioRepository : IUsuarioRepository
    {
        private readonly AppDbContext _context;

        public UsuarioRepository(AppDbContext context)
        {
            _context = context;
        }

        public async Task<Usuario?> GetByIdAsync(string id)
        {
            if (string.IsNullOrEmpty(id) || !ObjectId.TryParse(id, out _))
                return null;

            return await _context.Usuarios.FirstOrDefaultAsync(u => u.Id == id);
        }

        public async Task<Usuario?> GetByEmailAsync(string email)
        {
            if (string.IsNullOrWhiteSpace(email))
                return null;

            var trimmed = email.Trim();
            var normalized = trimmed.ToLowerInvariant();

            var user = await _context.Usuarios.FirstOrDefaultAsync(u => u.Email == normalized);
            if (user != null)
                return user;

            if (!string.Equals(trimmed, normalized, StringComparison.Ordinal))
            {
                user = await _context.Usuarios.FirstOrDefaultAsync(u => u.Email == trimmed);
                if (user != null)
                    return user;
            }

            try
            {
                return await _context.Usuarios.FirstOrDefaultAsync(u => u.Email.ToLower() == normalized);
            }
            catch
            {
                return null;
            }
        }

        public async Task<Usuario?> GetByResetTokenHashAsync(string tokenHash)
        {
            if (string.IsNullOrEmpty(tokenHash))
                return null;

            return await _context.Usuarios.FirstOrDefaultAsync(u => u.ResetPasswordToken == tokenHash);
        }

        public async Task<Usuario> CreateAsync(Usuario usuario)
        {
            if (!string.IsNullOrWhiteSpace(usuario.Email))
                usuario.Email = usuario.Email.Trim().ToLowerInvariant();

            _context.Usuarios.Add(usuario);
            await _context.SaveChangesAsync();
            return usuario;
        }

        public async Task UpdateAsync(string id, Usuario usuario)
        {
            if (string.IsNullOrEmpty(id) || !ObjectId.TryParse(id, out _))
                return;

            var existing = await _context.Usuarios.FirstOrDefaultAsync(u => u.Id == id);
            if (existing != null)
            {
                existing.Nome = usuario.Nome;
                existing.Email = string.IsNullOrWhiteSpace(usuario.Email)
                    ? existing.Email
                    : usuario.Email.Trim().ToLowerInvariant();
                existing.PasswordHash = usuario.PasswordHash;
                existing.DataNascimento = usuario.DataNascimento;
                existing.TipoInvestimento = usuario.TipoInvestimento;
                existing.Role = usuario.Role;
                existing.Provider = usuario.Provider;
                // Campos de recuperação de senha
                existing.ResetPasswordToken = usuario.ResetPasswordToken;
                existing.ResetPasswordExpiry = usuario.ResetPasswordExpiry;
                existing.ResetPasswordTokenUsed = usuario.ResetPasswordTokenUsed;
                _context.Usuarios.Update(existing);
                await _context.SaveChangesAsync();
            }
        }

        public async Task DeleteAsync(string id)
        {
            if (string.IsNullOrEmpty(id) || !ObjectId.TryParse(id, out _))
                return;

            var existing = await _context.Usuarios.FirstOrDefaultAsync(u => u.Id == id);
            if (existing != null)
            {
                _context.Usuarios.Remove(existing);
                await _context.SaveChangesAsync();
            }
        }
    }
}
