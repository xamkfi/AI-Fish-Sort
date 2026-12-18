'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    // Earlier development installs used sync() and already have the renamed table.
    if (await queryInterface.tableExists('sorting_units')) return;
    await queryInterface.createTable('locations', {
      id: {
        allowNull: false,
        primaryKey: true,
        type: Sequelize.UUID,
        defaultValue: Sequelize.UUIDV4
      },
      name: {
        allowNull: false,
        type: Sequelize.STRING(120)
      },
      description: {
        allowNull: true,
        type: Sequelize.TEXT
      },
      createdAt: {
        allowNull: false,
        type: Sequelize.DATE
      },
      updatedAt: {
        allowNull: false,
        type: Sequelize.DATE
      }
    });

    await queryInterface.addIndex('locations', ['name']);
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.dropTable('locations');
  }
};
