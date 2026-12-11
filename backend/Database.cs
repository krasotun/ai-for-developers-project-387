using Npgsql;

namespace Backend;

internal static class Database
{
    private const string MigrationResourcePrefix = "Backend.Migrations.";

    /// <summary>
    /// Applies every embedded migration in file-name order, so later migrations can build on the
    /// tables created by earlier ones. Each migration script is idempotent and owns its transaction.
    /// </summary>
    internal static async Task MigrateAsync(NpgsqlDataSource dataSource, CancellationToken cancellationToken)
    {
        var assembly = typeof(Database).Assembly;
        var migrations = assembly.GetManifestResourceNames()
            .Where(static name => name.StartsWith(MigrationResourcePrefix, StringComparison.Ordinal)
                && name.EndsWith(".sql", StringComparison.Ordinal))
            .Order(StringComparer.Ordinal);

        foreach (var migration in migrations)
        {
            using var stream = assembly.GetManifestResourceStream(migration)
                ?? throw new InvalidOperationException($"Migration '{migration}' is missing from the assembly.");
            using var reader = new StreamReader(stream);
            await using var command = dataSource.CreateCommand(await reader.ReadToEndAsync(cancellationToken));
            await command.ExecuteNonQueryAsync(cancellationToken);
        }
    }
}
