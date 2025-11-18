// Note: you may see some ts errors, don't worry about them
export default {
    config: {
        // Disable video tutorials
        tutorials: false,
        // Disable notifications about new Strapi releases
        notifications: { releases: false }
    },

    register(app: any) {
        
        app.customFields.register({
            name: 'dependent-dropdown',
            type: 'json',
            intlLabel: {
                id: 'custom-fields.dependent-dropdown.label',
                defaultMessage: 'Depedent Dropdown',
            },
            intlDescription: {
                id: 'custom-fields.dependent-dropdown.description',
                defaultMessage: 'Category → Blog selector',
            },
            components: {
                Input: async () => {
                    const component = await import('./extensions/components/DependentDropdown');
                    return component;
                },
            },
        });

        console.log(` Custom field registered 🎉`);
    },

    bootstrap() { },
};